import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  pickKnown,
} from 'src/portfolio/contract-vocabulary';
import {
  badRequest,
  clampLimit,
  isoDate,
  listEnvelope,
  type Warning,
} from 'src/portfolio/list-envelope.util';
import { toMoney } from 'src/portfolio/money.util';
import { escapeLike } from 'src/utils/escape-like.util';
import { PAGE_INFO } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  query?: string;
  counterpartyId?: string;
  contractTypes?: string[];
  statuses?: string[];
  governingLaw?: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  endFrom?: string;
  endTo?: string;
  valueMin?: number;
  valueMax?: number;
  currency?: string;
  matterId?: string;
  orderBy?: 'endDate' | 'effectiveDate' | 'name' | 'value' | 'updated';
  direction?: 'asc' | 'desc';
  limit?: number;
  after?: string;
};

const MAX_LIMIT = 50;
/** Tokens this short are matched as whole words rather than as substrings. */
const SHORT_WORD = 3;
const DEFAULT_LIMIT = 20;
const ORDER_FIELDS = {
  endDate: 'endDate',
  effectiveDate: 'effectiveDate',
  name: 'name',
  updated: 'updatedAt',
} as const;

/**
 * search_contracts: compact ranked rows over the Contract object with typed filters, an exact total and a cursor.
 * Runs as the caller, so it returns what they may see. Detail, digest and clauses are for contracts-get.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const warnings: Warning[] = [];
  const limit = clampLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);

  const types = pickKnown(input.contractTypes, CONTRACT_TYPES);
  const statuses = pickKnown(input.statuses, CONTRACT_STATUSES);
  if (types.unknown.length || statuses.unknown.length)
    return badRequest('Unknown contractTypes or statuses', {
      contractTypes: types.unknown,
      statuses: statuses.unknown,
      allowedTypes: CONTRACT_TYPES,
      allowedStatuses: CONTRACT_STATUSES,
    });
  const dates = {
    effectiveFrom: isoDate(input.effectiveFrom),
    effectiveTo: isoDate(input.effectiveTo),
    endFrom: isoDate(input.endFrom),
    endTo: isoDate(input.endTo),
  };
  const badDates = Object.entries(dates)
    .filter(([, v]) => v === 'invalid')
    .map(([k]) => k);
  if (badDates.length)
    return badRequest('Dates must be ISO calendar dates (YYYY-MM-DD)', {
      fields: badDates,
    });
  if (
    (input.valueMin !== undefined || input.valueMax !== undefined) &&
    !input.currency
  )
    return badRequest('currency is required when valueMin or valueMax is set');

  const words = (input.query ?? '')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1)
    .slice(0, 6);
  const and: Record<string, unknown>[] = [];
  for (const w of words) {
    // A short token such as "GE" would match inside "Agreement" as a substring; the filter API has no word
    // boundary operator at runtime, so short tokens are matched at the start, the end, or between spaces.
    const patterns =
      w.length <= SHORT_WORD
        ? [
            `${escapeLike(w)} %`,
            `% ${escapeLike(w)}`,
            `% ${escapeLike(w)} %`,
            escapeLike(w),
          ]
        : [`%${escapeLike(w)}%`];
    and.push({
      // The digest names every party and the subject of the deal, so a contract is found by the company it
      // concerns even when the counterparty field holds someone else (a shareholders' representative, say).
      or: patterns.flatMap((like) => [
        { name: { ilike: like } },
        { summary: { ilike: like } },
        { digest: { ilike: like } },
        { counterparty: { name: { ilike: like } } },
      ]),
    });
  }
  if (input.counterpartyId)
    and.push({ counterpartyId: { eq: input.counterpartyId } });
  if (input.matterId) and.push({ matterId: { eq: input.matterId } });
  if (types.known.length) and.push({ contractType: { in: types.known } });
  if (statuses.known.length) and.push({ status: { in: statuses.known } });
  if (input.governingLaw)
    and.push({
      governingLaw: { ilike: `%${escapeLike(input.governingLaw)}%` },
    });
  if (dates.effectiveFrom)
    and.push({ effectiveDate: { gte: dates.effectiveFrom } });
  if (dates.effectiveTo)
    and.push({ effectiveDate: { lte: dates.effectiveTo } });
  if (dates.endFrom) and.push({ endDate: { gte: dates.endFrom } });
  if (dates.endTo) and.push({ endDate: { lte: dates.endTo } });
  if (input.currency) {
    and.push({ value: { currencyCode: { eq: input.currency } } });
    if (input.valueMin !== undefined)
      and.push({
        value: {
          amountMicros: { gte: Math.round(input.valueMin * 1_000_000) },
        },
      });
    if (input.valueMax !== undefined)
      and.push({
        value: {
          amountMicros: { lte: Math.round(input.valueMax * 1_000_000) },
        },
      });
  }

  const direction =
    input.direction === 'desc' ? 'DescNullsLast' : 'AscNullsLast';
  const orderBy =
    input.orderBy === 'value'
      ? [{ value: { amountMicros: direction } }, { name: 'AscNullsLast' }]
      : [
          { [ORDER_FIELDS[input.orderBy ?? 'name']]: direction },
          { name: 'AscNullsLast' },
        ];

  const client = new CoreApiClient();
  const { contracts } = await client.query({
    contracts: {
      __args: {
        filter: and.length ? { and } : {},
        orderBy: orderBy as never,
        first: limit,
        ...(input.after ? { after: input.after } : {}),
      },
      totalCount: true,
      pageInfo: PAGE_INFO,
      edges: {
        node: {
          id: true,
          name: true,
          contractType: true,
          status: true,
          effectiveDate: true,
          endDate: true,
          noticePeriodDays: true,
          autoRenew: true,
          governingLaw: true,
          value: { amountMicros: true, currencyCode: true },
          counterparty: { id: true, name: true },
          matter: { id: true, name: true },
          documentVersions: {
            __args: {
              first: 1,
              orderBy: [{ versionNumber: 'DescNullsLast' }],
            },
            edges: {
              node: {
                id: true,
                name: true,
                versionNumber: true,
                clauseCount: true,
                clauseCoverage: true,
                documentIntent: true,
              },
            },
          },
        },
      },
    },
  });

  const items = (contracts?.edges ?? []).map(({ node }) => {
    const latest = node.documentVersions?.edges?.[0]?.node ?? null;
    return {
      id: node.id,
      name: node.name,
      contractType: node.contractType ?? null,
      status: node.status ?? null,
      counterparty: node.counterparty
        ? { id: node.counterparty.id, name: node.counterparty.name }
        : null,
      effectiveDate: node.effectiveDate ?? null,
      endDate: node.endDate ?? null,
      noticePeriodDays: node.noticePeriodDays ?? null,
      autoRenew: node.autoRenew === true,
      value: toMoney(node.value),
      governingLaw: node.governingLaw || null,
      matter: node.matter
        ? { id: node.matter.id, name: node.matter.name }
        : null,
      latestVersion: latest
        ? {
            id: latest.id,
            name: latest.name,
            versionNumber: latest.versionNumber ?? null,
            indexed: (latest.clauseCount ?? 0) > 0,
            clauseCount: latest.clauseCount ?? null,
            clauseCoverage: latest.clauseCoverage ?? null,
            documentIntent: latest.documentIntent ?? null,
          }
        : null,
    };
  });
  if (words.length)
    warnings.push({
      code: 'pattern_match',
      message:
        'query matches words in the name, summary, digest and counterparty name by pattern (whole words for tokens of three characters or fewer), not by relevance ranking',
    });
  return listEnvelope(
    items,
    contracts?.totalCount ?? null,
    contracts?.pageInfo?.hasNextPage ? contracts.pageInfo.endCursor : null,
    warnings,
  );
};

export default defineLogicFunction({
  universalIdentifier: 'ca3acc18-aa0b-4256-9e89-5a9cefcacb51',
  name: 'contracts-search',
  description:
    'search_contracts: compact rows over the contract repository with typed filters (type, status, counterparty, dates, value by currency, matter), an exact total and a cursor. No digest or clauses; use contracts-get for one contract.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/contracts/search',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
