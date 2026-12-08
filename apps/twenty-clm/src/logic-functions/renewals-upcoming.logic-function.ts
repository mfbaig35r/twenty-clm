import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  CONTRACT_STATUSES,
  LIVE_STATUSES,
  pickKnown,
} from 'src/portfolio/contract-vocabulary';
import {
  badRequest,
  clampLimit,
  isoDate,
  listEnvelope,
  today,
  type Warning,
} from 'src/portfolio/list-envelope.util';
import {
  renewalWindow,
  type RenewalContract,
} from 'src/portfolio/renewal-window.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  windowDays?: number;
  kinds?: ('notice' | 'expiry')[];
  statuses?: string[];
  matterId?: string;
  limit?: number;
  /** Offset into the computed, date-ordered list; the list is small enough to recompute per page. */
  offset?: number;
  asOf?: string;
};

const MAX_WINDOW = 365;
const MAX_LIMIT = 100;

/**
 * get_renewals: notice and expiry deadlines in a window, computed on the server from the contract fields over
 * every live contract the caller may see. Contracts with no end date are counted and named in the warnings,
 * never dropped; missed notice deadlines on running contracts are reported as missed.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const windowDays = clampLimit(input.windowDays, 90, MAX_WINDOW);
  const limit = clampLimit(input.limit, 50, MAX_LIMIT);
  const offset = Math.max(0, Math.trunc(input.offset ?? 0));
  const asOf = isoDate(input.asOf);
  if (asOf === 'invalid')
    return badRequest('asOf must be an ISO calendar date');
  const kinds = (input.kinds ?? ['notice', 'expiry']).filter(
    (k): k is 'notice' | 'expiry' => k === 'notice' || k === 'expiry',
  );
  if (kinds.length === 0)
    return badRequest('kinds must include notice, expiry or both');
  const statuses = pickKnown(input.statuses, CONTRACT_STATUSES);
  if (statuses.unknown.length)
    return badRequest('Unknown statuses', {
      unknown: statuses.unknown,
      allowed: CONTRACT_STATUSES,
    });
  const live = statuses.known.length ? statuses.known : LIVE_STATUSES;

  const client = new CoreApiClient();
  const edges = await pageAll((after) =>
    client
      .query({
        contracts: {
          __args: {
            filter: {
              and: [
                { status: { in: [...live] } },
                ...(input.matterId
                  ? [{ matterId: { eq: input.matterId } }]
                  : []),
              ],
            },
            orderBy: [{ endDate: 'AscNullsLast' }],
            first: PAGE,
            after,
          },
          pageInfo: PAGE_INFO,
          edges: {
            node: {
              id: true,
              name: true,
              status: true,
              effectiveDate: true,
              endDate: true,
              noticePeriodDays: true,
              autoRenew: true,
              counterparty: { id: true, name: true },
            },
          },
        },
      })
      .then((r) => r.contracts),
  );
  const contracts: RenewalContract[] = edges.map(({ node }) => ({
    id: node.id,
    name: node.name ?? '',
    status: node.status ?? null,
    endDate: node.endDate ?? null,
    noticePeriodDays: node.noticePeriodDays ?? null,
    autoRenew: node.autoRenew === true,
    counterparty: node.counterparty
      ? { id: node.counterparty.id, name: node.counterparty.name ?? '' }
      : null,
  }));
  const effectiveDates = Object.fromEntries(
    edges.map(({ node }) => [node.id, node.effectiveDate]),
  );
  const window = renewalWindow(
    contracts,
    asOf ?? today(),
    windowDays,
    kinds,
    effectiveDates,
  );

  // Which deadlines already have an obligation from the daily sweep, so a client does not propose duplicates.
  const contractIds = [...new Set(window.deadlines.map((d) => d.contract_id))];
  const existing = new Set<string>();
  if (contractIds.length) {
    const obligationEdges = await pageAll((after) =>
      client
        .query({
          obligations: {
            __args: {
              filter: {
                and: [
                  { contractId: { in: contractIds } },
                  { kind: { in: ['RENEWAL_NOTICE', 'EXPIRY'] } },
                  { proposed: { eq: false } },
                ],
              },
              first: PAGE,
              after,
            },
            pageInfo: PAGE_INFO,
            edges: {
              node: { id: true, contractId: true, kind: true, status: true },
            },
          },
        })
        .then((r) => r.obligations),
    );
    for (const { node } of obligationEdges)
      existing.add(
        `${node.contractId}:${node.kind === 'RENEWAL_NOTICE' ? 'notice' : 'expiry'}`,
      );
  }

  const items = window.deadlines.slice(offset, offset + limit).map((d) => ({
    contractId: d.contract_id,
    contract: d.contract,
    counterparty: d.counterparty,
    status: d.status,
    kind: d.kind,
    dueDate: d.due_date,
    daysUntil: d.days_until,
    timing: d.timing,
    endDate: d.end_date,
    noticePeriodDays: d.notice_period_days,
    autoRenew: d.auto_renew,
    obligationExists: existing.has(`${d.contract_id}:${d.kind}`),
  }));
  const warnings: Warning[] = [];
  if (window.unscheduled.length)
    warnings.push({
      code: 'unscheduled_contracts',
      message: `${window.unscheduled.length} live contract${window.unscheduled.length === 1 ? '' : 's'} have no end date and cannot be scheduled: ${window.unscheduled
        .slice(0, 5)
        .map((u) => u.name)
        .join('; ')}${window.unscheduled.length > 5 ? '; ...' : ''}`,
    });
  for (const d of window.defective)
    warnings.push({
      code: 'defective_dates',
      message: `${d.name} (${d.id}): ${d.reason}`,
    });
  warnings.push({
    code: 'dates_from_fields_only',
    message:
      'Deadlines derive from the recorded end date, notice period and auto-renew flag. A term or renewal clause may state dates the fields lack: search clauses of type TERM or TERMINATION for "renew" to read them',
  });
  warnings.push({
    code: 'date_semantics',
    message: `Deadlines compared on the UTC calendar date ${asOf ?? today()}; notice = end date minus notice period; auto-renewing contracts have no expiry deadline`,
  });
  const next =
    offset + limit < window.deadlines.length ? String(offset + limit) : null;
  return {
    ...listEnvelope(items, window.deadlines.length, next, warnings),
    windowDays,
    asOf: asOf ?? today(),
    contractsConsidered: contracts.length,
    unscheduled: window.unscheduled,
    defective: window.defective,
  };
};

export default defineLogicFunction({
  universalIdentifier: '2f38fab7-ebb2-4322-8ecb-dbaef57faadc',
  name: 'renewals-upcoming',
  description:
    'get_renewals: notice and expiry deadlines within a window over live contracts, computed from end date, notice period and auto-renew on the server, with missed notices, unscheduled contracts and whether the daily sweep already created an obligation. Fields only: term clauses may hold dates the fields lack.',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/renewals/upcoming',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
