import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { indexVersionClauses } from 'src/clauses/index-version-clauses.service';
import { proposeVersionObligations } from 'src/clauses/propose-version-obligations.service';
import { proposeFromRules } from 'src/clauses/propose-from-rules.service';
import { runModelSteps } from 'src/clauses/run-model-steps.service';
import { readCounts } from 'src/migration/read-counts.util';
import { readState } from 'src/migration/read-state.util';
import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { selectComplete } from 'src/model/select-model';
import { type ReadState } from 'src/types/read-state';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { errorMessage } from 'src/utils/error-message.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  runId?: string;
  limit?: number;
  /** Read again the files whose reading failed. */
  retryFailed?: boolean;
  /** Read again the files read before a model was configured. */
  reread?: boolean;
  /** Only count: say what is waiting and whether a model is configured. */
  dryRun?: boolean;
};

/**
 * POST /s/migration/runs/read: reads the next files a run created, a few per call: clauses cut and facts read
 * (indexing), then with a model configured the clause labels, parties, digest and field proposals (indexing runs
 * those too) and the proposed obligations. Each file's state and note land on its Migration Item; the run's read
 * counts are recounted from the items. Call again until nothing remains. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const input = routeBody<Input>(event);
  if (!input.runId) return jsonResponse({ error: 'runId is required' }, 400);
  const runId = input.runId;
  const limit = Math.min(Math.max(1, input.limit ?? 2), 5);
  let modelOn: boolean;
  try {
    modelOn = selectComplete() !== null;
  } catch (error) {
    if (error instanceof ModelConfigurationError)
      return jsonResponse({ error: error.message }, 409);
    throw error;
  }
  if (input.reread && !modelOn)
    return jsonResponse(
      {
        error:
          'Reading again needs a model: configure AI_PROVIDER and AI_API_KEY first.',
      },
      409,
    );
  const client = new CoreApiClient({ runAs: 'application' });
  const again = [
    ...(input.retryFailed ? ['FAILED' as const] : []),
    ...(input.reread ? ['CLAUSES_ONLY' as const] : []),
  ];

  // An export row with no document has nothing to read: it carries no reading state (rows recorded before that rule
  // may have been marked failed or waiting).
  if (!input.dryRun)
    await client.mutation({
      updateMigrationItems: {
        __args: {
          filter: {
            migrationRunId: { eq: runId },
            documentVersionId: { is: 'NULL' },
            readStatus: { is: 'NOT_NULL' },
          },
          data: { readStatus: null, readNote: null },
        },
        id: true,
      },
    });
  const results: {
    file: string;
    readStatus: ReadState['readStatus'];
    readNote: string;
  }[] = [];
  if (!input.dryRun) {
    const { migrationItems } = await client.query({
      migrationItems: {
        __args: {
          filter: {
            migrationRunId: { eq: runId },
            outcome: { eq: 'CREATED' },
            documentVersionId: { is: 'NOT_NULL' },
            or: [
              { readStatus: { is: 'NULL' } },
              { readStatus: { in: ['PENDING', ...again] } },
            ],
          },
          orderBy: [{ name: 'AscNullsLast' }],
          first: limit,
        },
        edges: {
          node: {
            id: true,
            name: true,
            documentVersionId: true,
            contractId: true,
            reading: true,
            readStatus: true,
            documentVersion: { textFromOcr: true },
          },
        },
      },
    });
    for (const { node } of migrationItems?.edges ?? []) {
      let state: ReadState;
      if (!node.documentVersionId)
        state = { readStatus: 'FAILED', readNote: 'No stored version to read' };
      else {
        try {
          // Indexing cuts a file not yet cut and, with a model, runs the model steps. A file the automatic run cut on
          // creation (clauses only, as a migrated file) gets its model steps here.
          let index = await indexVersionClauses(
            node.documentVersionId,
            false,
            client,
          );
          if (
            index.skipped === 'already indexed' &&
            index.clauses > 0 &&
            modelOn &&
            node.contractId
          ) {
            const steps = await runModelSteps(
              node.documentVersionId,
              node.contractId,
              client,
            );
            index = {
              ...index,
              ...(steps.model ? { model: steps.model } : {}),
            };
          }
          const indexed =
            (!index.skipped || index.skipped === 'already indexed') &&
            index.clauses > 0;
          const obligations = !indexed
            ? null
            : modelOn
              ? await proposeVersionObligations(
                  node.documentVersionId,
                  undefined,
                  client,
                ).catch((error) => ({
                  status: 'error' as const,
                  message: errorMessage(error).slice(0, 160),
                }))
              : ({ status: 'off' } as const);
          state = readState(index, obligations, node.reading ?? null);
          // The rules fill in what they can: everything they read without a model, a status suggestion with one.
          if (indexed) {
            const ruled = await proposeFromRules(
              client,
              node.documentVersionId,
              {
                fields: modelOn ? 'status' : 'all',
              },
            ).catch(() => 0);
            if (ruled)
              state = {
                ...state,
                readNote: `${state.readNote}; ${ruled} value${ruled === 1 ? '' : 's'} proposed from the rules`,
              };
          }
          if (node.documentVersion?.textFromOcr)
            state = {
              ...state,
              readNote: `${state.readNote.replace('(cut on import)', '(cut from the OCR text)')} (text from OCR)`,
            };
        } catch (error) {
          state = {
            readStatus: 'FAILED',
            readNote: errorMessage(error).slice(0, 300),
          };
        }
      }
      await client.mutation({
        updateMigrationItem: { __args: { id: node.id, data: state }, id: true },
      });
      results.push({ file: node.name ?? '', ...state });
    }
  }

  const statuses = (
    await pageAll((after) =>
      client
        .query({
          migrationItems: {
            __args: {
              filter: {
                migrationRunId: { eq: runId },
                outcome: { eq: 'CREATED' },
                documentVersionId: { is: 'NOT_NULL' },
              },
              first: PAGE,
              after,
            },
            edges: { node: { readStatus: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.migrationItems),
    )
  ).map((e) => e.node.readStatus);
  const counts = readCounts(statuses);
  if (!input.dryRun)
    await client.mutation({
      updateMigrationRun: {
        __args: {
          id: runId,
          data: {
            readDone: counts.read,
            needsOcr: counts.needsOcr,
            readFailed: counts.failed,
          },
        },
        id: true,
      },
    });
  const remaining =
    counts.pending +
    (input.retryFailed ? counts.failed : 0) +
    (input.reread ? counts.clausesOnly : 0);
  // Without our own entities named, no counterparty can be told apart from us, and none is proposed.
  const ourEntitiesSet = (process.env.OUR_ENTITIES ?? '').trim().length > 0;
  return {
    model: modelOn ? 'on' : 'off',
    ourEntitiesSet,
    processed: results.length,
    remaining,
    counts,
    results,
  };
};

export default defineLogicFunction({
  universalIdentifier: '1cdf547b-d072-46ed-8438-35db2d8a2e26',
  name: 'migration-run-read',
  description:
    'Read the next files a migration run created: clauses, facts and, with a model, parties, digest, proposals and obligations; administrators only',
  timeoutSeconds: 900,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/runs/read',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
