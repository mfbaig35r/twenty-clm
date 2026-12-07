import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { diffClauses } from 'src/clauses/diff-clauses.util';
import { loadVersionClauses } from 'src/clauses/load-version-clauses.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  fromVersionId?: string;
  toVersionId?: string;
  includeUnchanged?: boolean;
};

/**
 * diff_clauses: what changed between two versions of the same contract, clause by clause. Runs as the calling
 * member, so it sees only what they may see. Both versions must already be cut into clauses.
 */
const handler = async (event: unknown) => {
  const {
    fromVersionId,
    toVersionId,
    includeUnchanged = false,
  } = routeBody<Input>(event);
  if (!fromVersionId || !toVersionId)
    return jsonResponse(
      { error: 'fromVersionId and toVersionId are required' },
      400,
    );
  const client = new CoreApiClient();
  const { documentVersions } = await client.query({
    documentVersions: {
      __args: { filter: { id: { in: [fromVersionId, toVersionId] } } },
      edges: {
        node: {
          id: true,
          name: true,
          contractId: true,
          clauseCount: true,
          contract: { name: true },
        },
      },
    },
  });
  const versions = new Map(
    (documentVersions?.edges ?? []).map((e) => [e.node.id, e.node]),
  );
  const from = versions.get(fromVersionId),
    to = versions.get(toVersionId);
  if (!from || !to)
    return jsonResponse({ error: 'Document version not found' }, 404);
  if (from.contractId !== to.contractId)
    return jsonResponse(
      { error: 'Both versions must belong to the same contract' },
      400,
    );
  if (!from.clauseCount || !to.clauseCount)
    return jsonResponse(
      {
        error:
          'Both versions must be cut into clauses first (POST /s/clauses/index)',
      },
      409,
    );
  const [a, b] = await Promise.all([
    loadVersionClauses(client, fromVersionId),
    loadVersionClauses(client, toVersionId),
  ]);
  const { changes, summary } = diffClauses(a, b);
  return {
    contractId: from.contractId,
    contract: from.contract?.name ?? null,
    from: { documentVersionId: from.id, version: from.name, clauses: a.length },
    to: { documentVersionId: to.id, version: to.name, clauses: b.length },
    summary,
    changes: changes
      .filter((c) => includeUnchanged || c.status !== 'unchanged')
      .map((c) => {
        // The newer side where there is one; a removed clause only has its old side.
        const shown = c.to ?? c.from;
        return {
          status: c.status,
          clausePath: shown.clausePath,
          previousPath:
            c.from && c.to && c.from.clausePath !== c.to.clausePath
              ? c.from.clausePath
              : undefined,
          heading: shown.heading || null,
          clauseType: shown.clauseType,
          fromClauseId: c.from?.id ?? null,
          toClauseId: c.to?.id ?? null,
          similarity: Number(c.similarity.toFixed(3)),
          // The changed words only, with a little context, so an answer can quote the edit.
          edits: c.words
            .filter((w) => w.kind !== 'same')
            .map((w) => `${w.kind === 'added' ? '+' : '-'} ${w.text.trim()}`)
            .slice(0, 40),
          text:
            c.status === 'added' || c.status === 'removed'
              ? shown.text.slice(0, 600)
              : undefined,
        };
      }),
  };
};

export default defineLogicFunction({
  universalIdentifier: '9a70962b-3ebe-4294-80d4-3b00640fd131',
  name: 'clauses-diff',
  description:
    'diff_clauses: what changed between two versions of the same contract, clause by clause: added, removed, changed (with the edited words), renumbered. Use the documentVersionIds from the contract; both must be cut into clauses.',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/diff',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        fromVersionId: {
          type: 'string',
          description: 'The older document version id',
        },
        toVersionId: {
          type: 'string',
          description: 'The newer document version id',
        },
        includeUnchanged: {
          type: 'boolean',
          description: 'Also list clauses that did not change',
        },
      },
      required: ['fromVersionId', 'toVersionId'],
    },
  },
});
