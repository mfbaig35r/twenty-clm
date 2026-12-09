import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  OBLIGATION_KINDS,
  OBLIGATION_STATUSES,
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
import { PAGE_INFO } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Standing = 'accepted' | 'proposed' | 'both';

type Input = {
  contractId?: string;
  matterId?: string;
  /** accepted (default): obligations a person entered or accepted; proposed: the model's suggestions awaiting review. */
  standing?: Standing;
  kinds?: string[];
  statuses?: string[];
  dueFrom?: string;
  dueTo?: string;
  /** Only accepted obligations that are OVERDUE, or OPEN with a due date before asOf. */
  overdueOnly?: boolean;
  asOf?: string;
  limit?: number;
  after?: string;
};

const MAX_LIMIT = 100;
const DAY_MS = 86_400_000;

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/**
 * get_obligations: the obligations the caller may see, with proposed and accepted kept apart. An accepted
 * obligation is a commitment someone entered or confirmed; a proposed one is the model's reading of a clause,
 * awaiting a person. The default returns accepted only, and the counts block always says how many of each exist,
 * so an empty accepted list is never mistaken for "no obligations".
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const limit = clampLimit(input.limit, 50, MAX_LIMIT);
  const standing: Standing =
    input.standing === 'proposed' || input.standing === 'both'
      ? input.standing
      : 'accepted';
  const asOf = isoDate(input.asOf) ?? today();
  const dueFrom = isoDate(input.dueFrom);
  const dueTo = isoDate(input.dueTo);
  if (asOf === 'invalid' || dueFrom === 'invalid' || dueTo === 'invalid')
    return badRequest('asOf, dueFrom and dueTo must be ISO calendar dates');
  const kinds = pickKnown(input.kinds, OBLIGATION_KINDS);
  const statuses = pickKnown(input.statuses, OBLIGATION_STATUSES);
  if (kinds.unknown.length || statuses.unknown.length)
    return badRequest('Unknown kinds or statuses', {
      kinds: kinds.unknown,
      statuses: statuses.unknown,
      allowedKinds: OBLIGATION_KINDS,
      allowedStatuses: OBLIGATION_STATUSES,
    });

  // The scope every count shares; standing, the due window and overdue are layered on top so the counts stay
  // comparable. The due window is kept apart because it silently drops undated rows, which the counts must show.
  const scope: Record<string, unknown>[] = [];
  if (input.contractId) scope.push({ contractId: { eq: input.contractId } });
  if (input.matterId) scope.push({ matterId: { eq: input.matterId } });
  if (kinds.known.length) scope.push({ kind: { in: kinds.known } });
  if (statuses.known.length) scope.push({ status: { in: statuses.known } });
  const window: Record<string, unknown>[] = [];
  if (dueFrom) window.push({ dueDate: { gte: dueFrom } });
  if (dueTo) window.push({ dueDate: { lte: dueTo } });
  const undated = { dueDate: { is: 'NULL' } };

  const accepted = { proposed: { eq: false } };
  const proposed = { proposed: { eq: true } };
  const overdue = {
    or: [
      { status: { eq: 'OVERDUE' } },
      { and: [{ status: { eq: 'OPEN' } }, { dueDate: { lt: asOf } }] },
    ],
  };
  const standingFilter =
    standing === 'both' ? [] : [standing === 'accepted' ? accepted : proposed];
  const and: Record<string, unknown>[] = [
    ...scope,
    ...window,
    ...standingFilter,
  ];
  if (input.overdueOnly) and.push(accepted, overdue);

  const client = new CoreApiClient();
  const count = async (filter: Record<string, unknown>[]) =>
    (
      await client.query({
        obligations: {
          __args: { filter: { and: filter }, first: 1 },
          totalCount: true,
          edges: { node: { id: true } },
        },
      })
    ).obligations?.totalCount ?? 0;
  const [
    { obligations },
    acceptedTotal,
    proposedTotal,
    overdueTotal,
    undatedTotal,
  ] = await Promise.all([
    client.query({
      obligations: {
        __args: {
          filter: and.length ? { and } : {},
          orderBy: [{ dueDate: 'AscNullsLast' }, { name: 'AscNullsLast' }],
          first: limit,
          ...(input.after ? { after: input.after } : {}),
        },
        totalCount: true,
        pageInfo: PAGE_INFO,
        edges: {
          node: {
            id: true,
            name: true,
            kind: true,
            status: true,
            outcome: true,
            proposed: true,
            dueDate: true,
            recurrence: true,
            obligor: true,
            obligee: true,
            trigger: true,
            source: true,
            confidence: true,
            contractId: true,
            contract: { name: true },
            owner: { name: { firstName: true, lastName: true } },
            documentClause: { id: true, clausePath: true, heading: true },
          },
        },
      },
    }),
    count([...scope, accepted]),
    count([...scope, proposed]),
    count([...scope, accepted, overdue]),
    count([...scope, ...standingFilter, undated]),
  ]);

  const items = (obligations?.edges ?? []).map(({ node: o }) => ({
    id: o.id,
    name: o.name ?? null,
    contractId: o.contractId ?? null,
    contract: o.contract?.name ?? null,
    standing: o.proposed === true ? 'proposed' : 'accepted',
    kind: o.kind ?? null,
    status: o.status ?? null,
    outcome: o.outcome ?? null,
    dueDate: o.dueDate ?? null,
    daysUntil: o.dueDate ? daysBetween(asOf, o.dueDate.slice(0, 10)) : null,
    recurrence: o.recurrence ?? null,
    obligor: o.obligor || null,
    obligee: o.obligee || null,
    trigger: o.trigger || null,
    source: o.source ?? null,
    modelSelfAssessment: o.proposed === true ? (o.confidence ?? null) : null,
    owner: o.owner
      ? `${o.owner.name?.firstName ?? ''} ${o.owner.name?.lastName ?? ''}`.trim() ||
        null
      : null,
    clause: o.documentClause
      ? {
          id: o.documentClause.id,
          path: o.documentClause.clausePath ?? null,
          heading: o.documentClause.heading ?? null,
        }
      : null,
  }));

  const warnings: Warning[] = [];
  if (standing !== 'accepted' && proposedTotal > 0)
    warnings.push({
      code: 'proposed_not_commitments',
      message: `${proposedTotal} proposed obligations are the model's reading of clauses awaiting a person's review; they are not commitments until accepted`,
    });
  if (acceptedTotal === 0 && proposedTotal > 0)
    warnings.push({
      code: 'no_accepted_obligations',
      message: `No obligation in this scope has been accepted; ${proposedTotal} are proposed. "No obligations" would be wrong; "none accepted yet" is right`,
    });
  if (undatedTotal > 0)
    warnings.push({
      code: window.length
        ? 'undated_excluded_by_window'
        : 'undated_obligations',
      message: window.length
        ? `${undatedTotal} obligations in scope have no due date and were excluded by dueFrom/dueTo; drop the window to see them`
        : `${undatedTotal} obligations in scope have no due date and are listed last; their clauses may state a date the field lacks`,
    });
  warnings.push({
    code: 'dates_from_fields_only',
    message:
      'Due dates are the recorded dueDate field; an obligation whose clause states a date the field lacks is not scheduled here',
  });

  return {
    asOf,
    standing,
    counts: {
      accepted: acceptedTotal,
      proposed: proposedTotal,
      overdueAccepted: overdueTotal,
      undated: undatedTotal,
    },
    ...listEnvelope(
      items,
      obligations?.totalCount ?? null,
      obligations?.pageInfo?.hasNextPage
        ? obligations.pageInfo.endCursor
        : null,
      warnings,
    ),
  };
};

export default defineLogicFunction({
  universalIdentifier: '281ff447-7628-4af5-a62f-c38ce55ff345',
  name: 'obligations-list',
  description:
    'Obligations the caller may see, proposed and accepted kept apart, with counts of each',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/obligations/list',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
