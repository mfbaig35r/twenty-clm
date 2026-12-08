import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { coverageBlock } from 'src/clauses/clause-coverage.util';
import { BLOCK_SEGMENTATION_FLOOR } from 'src/portfolio/contract-health.util';
import { LIVE_STATUSES } from 'src/portfolio/contract-vocabulary';
import { today } from 'src/portfolio/list-envelope.util';
import { sumByCurrency } from 'src/portfolio/money.util';
import {
  renewalWindow,
  type RenewalContract,
} from 'src/portfolio/renewal-window.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { matterId?: string; asOf?: string };

const SAMPLE = 5;
const WINDOWS = [30, 60, 90] as const;

const countBy = <T>(
  rows: readonly T[],
  key: (row: T) => string | null | undefined,
) => {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const k = key(row) ?? 'UNKNOWN';
    out[k] = (out[k] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(out).sort(([a], [b]) => a.localeCompare(b)),
  );
};

/**
 * portfolio_snapshot: the counts a client needs before it searches anything, computed on the server over every
 * row the caller may see (walking the cursor, never the first 200). Small by design: numbers, a few sample
 * ids with names so records can be addressed by name, and the state of the clause index.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const asOf = input.asOf ?? today();
  const client = new CoreApiClient();
  const scope = input.matterId
    ? { matterId: { eq: input.matterId } }
    : undefined;
  // Proposals, obligations and approvals carry no matter of their own; the contract's matter scopes them.
  const viaContract = input.matterId
    ? { contract: { matterId: { eq: input.matterId } } }
    : undefined;

  const [
    contracts,
    versions,
    openProposals,
    proposedObligations,
    pendingApprovals,
  ] = await Promise.all([
    pageAll((after) =>
      client
        .query({
          contracts: {
            __args: {
              filter: scope,
              orderBy: [{ createdAt: 'DescNullsLast' }],
              first: PAGE,
              after,
            },
            pageInfo: PAGE_INFO,
            edges: {
              node: {
                id: true,
                name: true,
                status: true,
                contractType: true,
                effectiveDate: true,
                endDate: true,
                noticePeriodDays: true,
                autoRenew: true,
                value: { amountMicros: true, currencyCode: true },
                counterparty: { id: true, name: true },
              },
            },
          },
        })
        .then((r) => r.contracts),
    ),
    pageAll((after) =>
      client
        .query({
          documentVersions: {
            __args: { filter: scope, first: PAGE, after },
            pageInfo: PAGE_INFO,
            edges: {
              node: {
                id: true,
                contractId: true,
                versionNumber: true,
                clauseCount: true,
                clauseCoverage: true,
                documentIntent: true,
              },
            },
          },
        })
        .then((r) => r.documentVersions),
    ),
    client.query({
      extractionProposals: {
        __args: {
          filter: viaContract
            ? { and: [viaContract, { status: { eq: 'PROPOSED' } }] }
            : { status: { eq: 'PROPOSED' } },
          first: 1,
        },
        totalCount: true,
      },
    }),
    client.query({
      obligations: {
        __args: {
          filter: viaContract
            ? { and: [viaContract, { proposed: { eq: true } }] }
            : { proposed: { eq: true } },
          first: 1,
        },
        totalCount: true,
      },
    }),
    client.query({
      approvals: {
        __args: {
          filter: viaContract
            ? { and: [viaContract, { decision: { eq: 'PENDING' } }] }
            : { decision: { eq: 'PENDING' } },
          first: 1,
        },
        totalCount: true,
      },
    }),
  ]);

  const rows = contracts.map((e) => e.node);
  const versionRows = versions.map((e) => e.node);
  const live: RenewalContract[] = rows
    .filter((c) =>
      (LIVE_STATUSES as readonly string[]).includes(c.status ?? ''),
    )
    .map((c) => ({
      id: c.id,
      name: c.name ?? '',
      status: c.status ?? null,
      endDate: c.endDate ?? null,
      noticePeriodDays: c.noticePeriodDays ?? null,
      autoRenew: c.autoRenew === true,
      counterparty: c.counterparty
        ? { id: c.counterparty.id, name: c.counterparty.name ?? '' }
        : null,
    }));
  const effectiveDates = Object.fromEntries(
    rows.map((c) => [c.id, c.effectiveDate]),
  );
  const renewals = Object.fromEntries(
    WINDOWS.map((days) => {
      const w = renewalWindow(
        live,
        asOf,
        days,
        ['notice', 'expiry'],
        effectiveDates,
      );
      return [
        `within_${days}_days`,
        {
          notice: w.deadlines.filter(
            (d) => d.kind === 'notice' && d.timing === 'upcoming',
          ).length,
          expiry: w.deadlines.filter((d) => d.kind === 'expiry').length,
          missedNotice: w.deadlines.filter((d) => d.timing === 'missed').length,
        },
      ];
    }),
  );
  const unscheduled = renewalWindow(live, asOf, 1, [], effectiveDates);
  const value = sumByCurrency(rows.map((c) => c.value));
  const liveValue = sumByCurrency(
    rows
      .filter((c) =>
        (LIVE_STATUSES as readonly string[]).includes(c.status ?? ''),
      )
      .map((c) => c.value),
  );

  // The latest version per contract is the one the clause tools search by default.
  const latestByContract = new Map<string, (typeof versionRows)[number]>();
  for (const v of versionRows) {
    const current = latestByContract.get(v.contractId ?? '');
    if (!current || (v.versionNumber ?? 0) > (current.versionNumber ?? 0))
      latestByContract.set(v.contractId ?? '', v);
  }
  const latest = [...latestByContract.values()];

  return {
    asOf,
    scope: input.matterId ? { matterId: input.matterId } : 'workspace',
    contracts: {
      total: rows.length,
      byStatus: countBy(rows, (c) => c.status),
      byType: countBy(rows, (c) => c.contractType),
      live: live.length,
      liveWithoutEndDate: unscheduled.unscheduled.length,
      withDefectiveDates: unscheduled.defective.length,
    },
    renewals,
    value: {
      all: value.totals,
      live: liveValue.totals,
      contractsWithoutValue: value.withoutValue,
    },
    index: {
      ...coverageBlock(
        `latest version of ${latest.length} contracts`,
        latest.map((v) => ({
          clauseCount: v.clauseCount ?? null,
          clauseCoverage: v.clauseCoverage ?? null,
        })),
        false,
      ),
      versionsTotal: versionRows.length,
      versionsOver200Clauses: versionRows.filter(
        (v) => (v.clauseCount ?? 0) > 200,
      ).length,
      blockSegmentationFloor: BLOCK_SEGMENTATION_FLOOR,
      byIntent: countBy(versionRows, (v) => v.documentIntent),
    },
    review: {
      openProposals: openProposals.extractionProposals?.totalCount ?? null,
      proposedObligations: proposedObligations.obligations?.totalCount ?? null,
      pendingApprovals: pendingApprovals.approvals?.totalCount ?? null,
    },
    sampleContracts: rows
      .slice(0, SAMPLE)
      .map((c) => ({ id: c.id, name: c.name, status: c.status ?? null })),
  };
};

export default defineLogicFunction({
  universalIdentifier: '3146d912-8888-4865-9652-dbe527be2b8b',
  name: 'portfolio-snapshot',
  description:
    'portfolio_snapshot: counts over the whole repository the caller may see: contracts by status and type, renewal and expiry deadlines in 30, 60 and 90 days, value by currency, clause-index state, open review items and five sample contracts. Call before searching.',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/portfolio/snapshot',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
