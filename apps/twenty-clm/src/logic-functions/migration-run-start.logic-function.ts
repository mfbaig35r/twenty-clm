import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  runId?: string;
  name?: string;
  source?: string;
  sourceKind?: 'FOLDER' | 'CLM_EXPORT';
  filesFound?: number;
};

/**
 * POST /s/migration/runs/start: opens a migration run, or reopens one to resume it (`runId`). The migration tool
 * calls it once it has walked the source, with the number of files it found. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const input = routeBody<Input>(event);
  if (
    typeof input.filesFound !== 'number' ||
    !Number.isInteger(input.filesFound) ||
    input.filesFound < 0
  )
    return jsonResponse({ error: 'filesFound must be a whole number' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });

  if (input.runId) {
    const updated = await client
      .mutation({
        updateMigrationRun: {
          __args: {
            id: input.runId,
            data: { status: 'RUNNING', filesFound: input.filesFound },
          },
          id: true,
          name: true,
        },
      })
      .catch((error) => notFoundAs(error, { updateMigrationRun: null }));
    if (!updated.updateMigrationRun)
      return jsonResponse({ error: 'Migration run not found' }, 404);
    return {
      id: updated.updateMigrationRun.id,
      name: updated.updateMigrationRun.name ?? '',
      resumed: true,
    };
  }

  if (!input.name?.trim() || !input.source?.trim())
    return jsonResponse({ error: 'name and source are required' }, 400);
  const created = await client.mutation({
    createMigrationRun: {
      __args: {
        data: {
          name: input.name.trim(),
          source: input.source.trim(),
          sourceKind:
            input.sourceKind === 'CLM_EXPORT' ? 'CLM_EXPORT' : 'FOLDER',
          status: 'RUNNING',
          filesFound: input.filesFound,
          startedAt: new Date().toISOString(),
        },
      },
      id: true,
    },
  });
  return {
    id: created.createMigrationRun?.id,
    name: input.name.trim(),
    resumed: false,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'e5f0100e-f606-44bb-a90c-afca8d08028b',
  name: 'migration-run-start',
  description:
    'Open a migration run, or reopen one to resume it; administrators only',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/runs/start',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
