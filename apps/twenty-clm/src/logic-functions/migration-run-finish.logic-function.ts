import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { migrationCounts } from 'src/migration/migration-counts.util';
import { migrationReport } from 'src/migration/migration-report.util';
import { type MigrationItemRow } from 'src/types/migration-item-row';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { runId?: string; interrupted?: boolean };

/**
 * POST /s/migration/runs/finish: counts the run's items, writes the counts and the reconciliation report onto the
 * run, and closes it: Finished when every file found has an outcome, Interrupted otherwise (or when the tool says
 * it was stopped). The counts come from the items, never from the tool. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId, interrupted } = routeBody<Input>(event);
  if (!runId) return jsonResponse({ error: 'runId is required' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });

  const found = await client
    .query({
      migrationRun: {
        __args: { filter: { id: { eq: runId } } },
        id: true,
        name: true,
        source: true,
        filesFound: true,
      },
    })
    .catch((error) => notFoundAs(error, { migrationRun: null }));
  const run = found.migrationRun;
  if (!run) return jsonResponse({ error: 'Migration run not found' }, 404);
  const items: MigrationItemRow[] = (
    await pageAll((after) =>
      client
        .query({
          migrationItems: {
            __args: {
              filter: { migrationRunId: { eq: runId } },
              first: PAGE,
              after,
            },
            edges: {
              node: { name: true, outcome: true, reason: true, reading: true },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.migrationItems),
    )
  ).map(({ node }) => ({
    name: node.name ?? '',
    outcome: node.outcome ?? null,
    reason: node.reason ?? null,
    reading: node.reading ?? null,
  }));
  const counts = migrationCounts(run.filesFound ?? 0, items);
  const report = migrationReport(
    { name: run.name ?? '', source: run.source ?? '' },
    counts,
    items,
  );
  await client.mutation({
    updateMigrationRun: {
      __args: {
        id: runId,
        data: {
          status:
            counts.reconciled && !interrupted ? 'FINISHED' : 'INTERRUPTED',
          created: counts.created,
          duplicates: counts.duplicates,
          skipped: counts.skipped,
          failed: counts.failed,
          report,
          finishedAt: new Date().toISOString(),
        },
      },
      id: true,
    },
  });
  return { counts, report };
};

export default defineLogicFunction({
  universalIdentifier: '35603632-ab37-465e-b41a-c052e4125845',
  name: 'migration-run-finish',
  description:
    'Count a migration run, write its reconciliation report and close it; administrators only',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/runs/finish',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
