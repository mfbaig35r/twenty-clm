import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type MigrationItemRow } from 'src/types/migration-item-row';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type ItemInput = {
  name?: string;
  sha256?: string;
  sizeBytes?: number;
  contentType?: string;
  reading?: NonNullable<MigrationItemRow['reading']>;
  outcome?: NonNullable<MigrationItemRow['outcome']>;
  reason?: string;
  contractId?: string;
  documentVersionId?: string;
};
type Input = { runId?: string; items?: ItemInput[] };

const OUTCOMES = ['CREATED', 'DUPLICATE', 'SKIPPED', 'FAILED'];
const READINGS = ['WORD', 'PDF_TEXT', 'PDF_SCAN', 'OTHER'];
const BATCH = 100;

/**
 * POST /s/migration/items/record: records what became of a batch of files (up to 100), one item per path in the
 * run. Recording a path again updates its item, so a resumed run turns a failure into its new outcome rather than
 * adding a second item. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId, items } = routeBody<Input>(event);
  if (!runId || !Array.isArray(items) || items.length === 0)
    return jsonResponse(
      { error: 'runId and a non-empty items list are required' },
      400,
    );
  if (items.length > BATCH)
    return jsonResponse({ error: `at most ${BATCH} items per call` }, 400);
  const invalid = items.find(
    (i) =>
      !i.name ||
      !OUTCOMES.includes(i.outcome ?? '') ||
      !READINGS.includes(i.reading ?? ''),
  );
  if (invalid)
    return jsonResponse(
      {
        error: 'each item needs a name, an outcome and a reading',
        item: invalid.name ?? null,
      },
      400,
    );
  const client = new CoreApiClient({ runAs: 'application' });

  const names = items.map((i) => i.name as string);
  const existing = await client.query({
    migrationItems: {
      __args: {
        filter: { migrationRunId: { eq: runId }, name: { in: names } },
        first: BATCH,
      },
      edges: { node: { id: true, name: true } },
    },
  });
  const idByName = new Map(
    (existing.migrationItems?.edges ?? []).map((e) => [
      e.node.name ?? '',
      e.node.id,
    ]),
  );
  const data = (i: ItemInput) => ({
    name: i.name as string,
    migrationRunId: runId,
    sha256: i.sha256 ?? null,
    sizeBytes: i.sizeBytes ?? null,
    contentType: i.contentType ?? null,
    reading: i.reading as NonNullable<MigrationItemRow['reading']>,
    outcome: i.outcome as NonNullable<MigrationItemRow['outcome']>,
    reason: i.reason ?? null,
    contractId: i.contractId ?? null,
    documentVersionId: i.documentVersionId ?? null,
    // A created file waits to be read (POST /s/migration/runs/read); an export row with no document has nothing to read.
    ...(i.outcome === 'CREATED' && i.documentVersionId
      ? { readStatus: 'PENDING' as const }
      : {}),
  });
  const fresh = items.filter((i) => !idByName.has(i.name as string));
  if (fresh.length)
    await client.mutation({
      createMigrationItems: { __args: { data: fresh.map(data) }, id: true },
    });
  const again = items.filter((i) => idByName.has(i.name as string));
  for (const i of again)
    await client.mutation({
      updateMigrationItem: {
        __args: { id: idByName.get(i.name as string) as string, data: data(i) },
        id: true,
      },
    });
  return { created: fresh.length, updated: again.length };
};

export default defineLogicFunction({
  universalIdentifier: '7003e1ee-ab76-4fd7-adf9-31d9dbea6248',
  name: 'migration-items-record',
  description:
    'Record what became of a batch of files in a migration run; administrators only',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/items/record',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
