import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { proposeFromRules } from 'src/clauses/propose-from-rules.service';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { runId?: string; limit?: number; after?: string };

/**
 * POST /s/migration/runs/propose: the rules' proposals for a run read before they existed, a few files per call in
 * name order (pass back `next` as `after`). A file read without a model gets everything the rules can propose; one
 * read with a model gets the status suggestion only. Never fills a field, never repeats an open value.
 * Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId, limit = 10, after } = routeBody<Input>(event);
  if (!runId) return jsonResponse({ error: 'runId is required' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });
  const { migrationItems } = await client.query({
    migrationItems: {
      __args: {
        filter: {
          migrationRunId: { eq: runId },
          outcome: { eq: 'CREATED' },
          readStatus: { in: ['READ', 'CLAUSES_ONLY'] },
          ...(after ? { name: { gt: after } } : {}),
        },
        orderBy: [{ name: 'AscNullsLast' }],
        first: Math.min(Math.max(1, limit), 25),
      },
      edges: {
        node: { name: true, documentVersionId: true, readStatus: true },
      },
    },
  });
  const nodes = (migrationItems?.edges ?? []).map((e) => e.node);
  let written = 0;
  const failed: string[] = [];
  for (const node of nodes) {
    if (!node.documentVersionId) continue;
    try {
      written += await proposeFromRules(client, node.documentVersionId, {
        fields: node.readStatus === 'READ' ? 'status' : 'all',
      });
    } catch (error) {
      failed.push(`${node.name}: ${errorMessage(error).slice(0, 120)}`);
    }
  }
  return {
    processed: nodes.length,
    written,
    failed,
    next: nodes.length ? (nodes[nodes.length - 1]?.name ?? null) : null,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'b086cb8f-d899-47e5-a7a3-cb9adbf8aa86',
  name: 'migration-run-propose',
  description:
    "Propose what the rules can read (and a status) for a migration run's files read before the rules proposals existed; administrators only",
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/runs/propose',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
