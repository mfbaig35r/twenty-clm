import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { refreshVersionFacts } from 'src/clauses/refresh-version-facts.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string; limit?: number; after?: string };

/**
 * POST /s/facts/refresh: re-read the rule facts of one version ({documentVersionId}) or of versions in creation
 * order ({limit, after} with the returned cursor), and re-check their open proposals. No model, no re-cut.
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
  const { documentVersionId, limit = 5, after } = routeBody<Input>(event);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  if (documentVersionId) {
    const r = await refreshVersionFacts(documentVersionId);
    return r
      ? json(r)
      : json(
          { error: 'Document version not found or not cut into clauses' },
          404,
        );
  }
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersions } = await client.query({
    documentVersions: {
      __args: {
        filter: {
          clauseCount: { gt: 0 },
          ...(after ? { createdAt: { gt: after } } : {}),
        },
        orderBy: [{ createdAt: 'AscNullsLast' }],
        first: Math.min(Math.max(1, limit), 20),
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
        ...(await refreshVersionFacts(node.id)),
      });
    } catch (error) {
      results.push({
        fileName: node.fileName,
        documentVersionId: node.id,
        error: (error as Error).message.slice(0, 160),
      });
    }
  }
  return json({ processed: results.length, cursor, results });
};

export default defineLogicFunction({
  universalIdentifier: 'c6167257-d248-453b-90df-895d57e6ffbb',
  name: 'facts-refresh',
  description:
    'Re-read the rule-based facts of cut versions after a rule change, and re-check their open proposals; no model',
  timeoutSeconds: 600,
  handler,
  httpRouteTriggerSettings: {
    path: '/facts/refresh',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
