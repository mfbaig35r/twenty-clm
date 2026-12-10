import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  parseDetail,
  recutVersionClauses,
  type RecutPlan,
} from 'src/clauses/recut-version-clauses.service';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { errorMessage } from 'src/utils/error-message.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  documentVersionId?: string;
  contractId?: string;
  /** Versions per call; the caller loops. */
  limit?: number;
  /** Default true: report the plan and write nothing. */
  dryRun?: boolean;
};

/**
 * POST /s/clauses/recut: re-cut indexed versions with the current segmenter, carrying the model's types and
 * subjects and moving every entity, proposal and obligation link onto the new clauses. Administrators only. Dry
 * run by default; with dryRun false it applies to up to `limit` versions per call, oldest first, and reports each.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  try {
    await assertCallerIsWorkspaceAdmin(
      event as { userWorkspaceId?: string | null; requestContext?: unknown },
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
  const input = routeBody<Input>(event);
  const dryRun = input.dryRun !== false;
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 10)), 50);
  const client = new CoreApiClient({ runAs: 'application' });
  const ids = input.documentVersionId
    ? [input.documentVersionId]
    : (
        await pageAll((after) =>
          client
            .query({
              documentVersions: {
                __args: {
                  filter: {
                    clauseCount: { gt: 0 },
                    ...(input.contractId
                      ? { contractId: { eq: input.contractId } }
                      : {}),
                  },
                  orderBy: [{ createdAt: 'AscNullsLast' }],
                  first: PAGE,
                  after,
                },
                edges: { node: { id: true } },
                pageInfo: PAGE_INFO,
              },
            })
            .then((r) => r.documentVersions),
        )
      ).map((e) => e.node.id);

  // A sweep that applies skips versions already re-cut (a finished CLAUSES_RECUT event), so a caller can loop
  // with a small limit and every call makes progress; pass a documentVersionId to re-cut one again on purpose.
  let pending = ids;
  if (!dryRun && !input.documentVersionId && ids.length) {
    const recut = new Set<string>();
    for (let i = 0; i < ids.length; i += PAGE) {
      const chunk = ids.slice(i, i + PAGE);
      const edges = await pageAll((after) =>
        client
          .query({
            documentEvents: {
              __args: {
                filter: {
                  // The generated client lags one apply behind a new select option (upstream ask 7).
                  eventType: { eq: 'CLAUSES_RECUT' as never },
                  documentVersionId: { in: chunk },
                },
                first: PAGE,
                after,
              },
              edges: { node: { documentVersionId: true, detail: true } },
              pageInfo: PAGE_INFO,
            },
          })
          .then((r) => r.documentEvents),
      );
      for (const { node } of edges)
        if (
          node.documentVersionId &&
          parseDetail(node.detail).phase === 'finished'
        )
          recut.add(node.documentVersionId);
    }
    pending = ids.filter((id) => !recut.has(id));
  }

  const plans: RecutPlan[] = [];
  const failures: { documentVersionId: string; error: string }[] = [];
  let done = 0;
  for (const id of pending) {
    if (done >= limit) break;
    try {
      const plan = await recutVersionClauses(id, dryRun);
      plans.push(plan);
      // A dry run can look at every version; an apply counts only what it changed.
      if (!dryRun && !plan.skipped) done += 1;
    } catch (error) {
      failures.push({
        documentVersionId: id,
        error: errorMessage(error).slice(0, 160),
      });
    }
  }
  const sum = (pick: (p: RecutPlan) => number) =>
    plans.reduce((n, p) => n + pick(p), 0);
  return {
    dryRun,
    versions: {
      considered: ids.length,
      alreadyRecut: ids.length - pending.length,
      planned: plans.length,
      applied: plans.filter((p) => p.applied).length,
      remaining: Math.max(0, pending.length - plans.length),
    },
    clauses: {
      before: sum((p) => p.clauses.before),
      after: sum((p) => p.clauses.after),
      emptyDropped: sum((p) => p.clauses.emptyDropped),
    },
    matched: {
      hash: sum((p) => p.matched.hash),
      path: sum((p) => p.matched.path),
      overlap: sum((p) => p.matched.overlap),
      position: sum((p) => p.matched.position),
      none: sum((p) => p.matched.none),
    },
    carried: {
      types: sum((p) => p.carried.types),
      subjects: sum((p) => p.carried.subjects),
    },
    links: {
      documentEntities: {
        total: sum((p) => p.links.documentEntities.total),
        orphaned: sum((p) => p.links.documentEntities.orphaned),
      },
      extractionProposals: {
        total: sum((p) => p.links.extractionProposals.total),
        orphaned: sum((p) => p.links.extractionProposals.orphaned),
      },
      obligations: {
        total: sum((p) => p.links.obligations.total),
        orphaned: sum((p) => p.links.obligations.orphaned),
      },
    },
    plans,
    failures,
  };
};

export default defineLogicFunction({
  universalIdentifier: '215b7d9f-8f11-4085-bd3b-e8aacbcd34d4',
  name: 'clauses-recut',
  description:
    'Re-cut indexed versions with the current segmenter, keeping model labels and moving every link; dry run by default',
  timeoutSeconds: 600,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/recut',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
