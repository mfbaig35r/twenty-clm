import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { digestVersion } from 'src/clauses/digest-version.service';
import { proposeVersionObligations } from 'src/clauses/propose-version-obligations.service';
import { resolveVersionParties } from 'src/clauses/resolve-version-parties.service';
import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.service';
import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { selectComplete } from 'src/model/select-model';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  limit?: number;
  after?: string;
  parties?: boolean;
  subjects?: boolean;
  digest?: boolean;
  obligations?: boolean;
  skipDone?: boolean;
};

/**
 * Model labelling for a repository that was cut before a model was configured: subjects and types, then parties,
 * for up to `limit` versions per call in creation order. Pass the returned `cursor` back as `after` to continue.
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
  // skipDone: leave alone what a model already did (clauses with summaries, versions with an intent), so a re-run only fills gaps.
  const {
    limit = 3,
    after,
    parties = true,
    subjects = true,
    digest = true,
    obligations = false,
    skipDone = false,
  } = routeBody<Input>(event);
  try {
    if (!selectComplete())
      return jsonResponse(
        { error: 'Needs AI_PROVIDER=anthropic or openai and AI_API_KEY.' },
        409,
      );
  } catch (error) {
    if (error instanceof ModelConfigurationError)
      return jsonResponse({ error: error.message }, 409);
    throw error;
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
        first: Math.min(Math.max(1, limit), 10),
      },
      edges: {
        node: {
          id: true,
          fileName: true,
          createdAt: true,
          contractId: true,
          documentIntent: true,
          contract: { digest: true },
        },
      },
    },
  });
  const results = [];
  let cursor: string | null = null;
  for (const { node } of documentVersions?.edges ?? []) {
    cursor = node.createdAt ?? cursor;
    const row: Record<string, unknown> = {
      fileName: node.fileName,
      documentVersionId: node.id,
    };
    try {
      const summarised = skipDone
        ? (
            await client.query({
              documentClauses: {
                __args: {
                  filter: {
                    documentVersionId: { eq: node.id },
                    summary: { neq: '' },
                  },
                  first: 1,
                },
                edges: { node: { id: true } },
              },
            })
          ).documentClauses?.edges?.length
        : 0;
      if (subjects && !(skipDone && summarised)) {
        const t = await typeVersionClausesWithModel(node.id);
        if (t.status === 'done')
          Object.assign(row, {
            sent: t.sent,
            subjects: t.subjects,
            typed: t.typed,
          });
      }
      // skipDone also leaves alone versions whose parties the model already resolved and contracts that already hold proposed obligations.
      const partiesDone = skipDone
        ? ((
            await client.query({
              documentEntities: {
                __args: {
                  filter: {
                    documentVersionId: { eq: node.id },
                    entityType: { eq: 'PARTY' },
                    source: { eq: 'MODEL' },
                  },
                  first: 1,
                },
                edges: { node: { id: true } },
              },
            })
          ).documentEntities?.edges?.length ?? 0) > 0
        : false;
      if (parties && !partiesDone) {
        const p = await resolveVersionParties(node.id);
        if (p.status === 'done')
          Object.assign(row, {
            parties: p.parties.map((x) => `${x.name} (${x.role})`),
          });
      }
      const obligationsDone =
        skipDone && obligations
          ? ((
              await client.query({
                obligations: {
                  __args: {
                    filter: {
                      contractId: { eq: node.contractId ?? '' },
                      source: { eq: 'MODEL' },
                    },
                    first: 1,
                  },
                  edges: { node: { id: true } },
                },
              })
            ).obligations?.edges?.length ?? 0) > 0
          : false;
      if (obligations && !obligationsDone) {
        const o = await proposeVersionObligations(node.id);
        if (o.status === 'done')
          Object.assign(row, {
            obligations: o.proposed,
            obligationDuplicates: o.duplicates,
          });
      }
      if (
        digest &&
        !(skipDone && node.documentIntent && node.contract?.digest)
      ) {
        const d = await digestVersion(node.id);
        if (d.status === 'done')
          Object.assign(row, {
            intent: d.intent,
            digestSentences: d.digestSentences,
            dropped: d.droppedSentences,
            proposed: d.proposed.map(
              (x) =>
                `${x.field}=${x.value}${x.verification === 'VERIFIED' ? ' ✓' : x.verification === 'UNVERIFIED' ? ' ?' : ''}${x.autoAccepted ? ' (auto)' : ''}`,
            ),
          });
      }
    } catch (error) {
      row.error = errorMessage(error).slice(0, 200);
    }
    results.push(row);
  }
  return jsonResponse({ processed: results.length, cursor, results });
};

export default defineLogicFunction({
  universalIdentifier: '4a510f39-2ee3-4d64-b8b7-c5d445574587',
  name: 'clauses-label-backfill',
  description:
    'Model-label subjects, summaries, types, parties and the digest with field proposals for already-cut versions, a few per call with a cursor',
  timeoutSeconds: 600,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/label-backfill',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
