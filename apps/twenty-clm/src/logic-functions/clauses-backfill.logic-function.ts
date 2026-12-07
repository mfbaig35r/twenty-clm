import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { indexVersionClauses } from 'src/clauses/index-version-clauses.service';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { errorMessage } from 'src/utils/error-message.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { limit?: number; force?: boolean; after?: string };

/**
 * Walks versions that have no clauses yet and indexes up to `limit` of them per call (default 10), so a
 * repository migrated before the clause layer existed can be structured in a loop without tripping limits.
 * With `force` every version is re-cut in creation order; pass the returned `cursor` back as `after` to continue.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  // Workspace-wide: administrators only (a role with the Workspace Apps permission).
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
  const { limit = 10, force = false, after } = routeBody<Input>(event);
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersions } = await client.query({
    documentVersions: {
      __args: {
        filter: force
          ? after
            ? { createdAt: { gt: after } }
            : {}
          : { clauseCount: { is: 'NULL' } },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: Math.min(Math.max(1, limit), 50),
      },
      edges: { node: { id: true, fileName: true, createdAt: true } },
    },
  });
  const results = [];
  let cursor: string | null = null;
  for (const { node } of documentVersions?.edges ?? []) {
    cursor = node.createdAt ?? cursor;
    try {
      results.push({
        fileName: node.fileName,
        ...(await indexVersionClauses(node.id, force)),
      });
    } catch (error) {
      results.push({
        fileName: node.fileName,
        documentVersionId: node.id,
        error: errorMessage(error).slice(0, 160),
      });
    }
  }
  const remaining = await client.query({
    documentVersions: {
      __args: { filter: { clauseCount: { is: 'NULL' } }, first: 1 },
      totalCount: true,
    },
  });
  return new Response(
    JSON.stringify({
      processed: results.length,
      remaining: remaining.documentVersions?.totalCount ?? null,
      cursor,
      results,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
};

export default defineLogicFunction({
  universalIdentifier: 'e4573187-cd97-4db4-a5f4-38960002b817',
  name: 'clauses-backfill',
  description: 'Index clauses for versions that have none yet, a few at a time',
  timeoutSeconds: 600,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/backfill',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
