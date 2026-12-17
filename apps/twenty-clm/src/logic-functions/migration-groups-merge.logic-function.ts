import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { mergeVersionOrder } from 'src/migration/merge-version-order.util';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  keepContractId?: string;
  mergeContractIds?: string[];
  /** The executed copy, which becomes the latest version and is marked Signed; null when none was confirmed. */
  executedVersionId?: string | null;
};

/**
 * POST /s/migration/groups/merge: makes copies of one document a single contract, as a person confirmed. The
 * merged contracts' versions move to the kept one, numbered in creation order with the executed copy last (marked
 * Signed); their clauses, facts, proposals, obligations and migration items follow; the emptied contracts go to
 * the trash. A contract that already has approvals or signature requests is refused: those are decisions about
 * that contract, not copies. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const input = routeBody<Input>(event);
  const keep = input.keepContractId;
  const merge = [...new Set(input.mergeContractIds ?? [])];
  if (!keep || merge.length === 0 || merge.includes(keep))
    return jsonResponse(
      {
        error:
          'keepContractId and mergeContractIds (not including it) are required',
      },
      400,
    );
  const client = new CoreApiClient({ runAs: 'application' });

  const { contracts } = await client.query({
    contracts: {
      __args: {
        filter: { id: { in: [keep, ...merge] } },
        first: merge.length + 1,
      },
      edges: {
        node: {
          id: true,
          name: true,
          approvals: { totalCount: true },
          signatureRequests: { totalCount: true },
        },
      },
    },
  });
  const found = new Map(
    (contracts?.edges ?? []).map((e) => [e.node.id, e.node]),
  );
  const missing = [keep, ...merge].filter((id) => !found.has(id));
  if (missing.length)
    return jsonResponse({ error: 'Contract not found', missing }, 404);
  const decided = merge.filter(
    (id) =>
      (found.get(id)?.approvals?.totalCount ?? 0) > 0 ||
      (found.get(id)?.signatureRequests?.totalCount ?? 0) > 0,
  );
  if (decided.length)
    return jsonResponse(
      {
        error:
          'These contracts have approvals or signature requests; merge them by hand',
        contracts: decided.map((id) => found.get(id)?.name),
      },
      409,
    );

  const { documentVersions } = await client.query({
    documentVersions: {
      __args: { filter: { contractId: { in: [keep, ...merge] } }, first: 200 },
      edges: { node: { id: true, name: true, createdAt: true } },
    },
  });
  const versions = (documentVersions?.edges ?? []).map((e) => ({
    id: e.node.id,
    name: e.node.name ?? null,
    createdAt: e.node.createdAt ?? '',
  }));
  const executed = input.executedVersionId ?? null;
  if (executed && !versions.some((v) => v.id === executed))
    return jsonResponse(
      { error: 'executedVersionId is not a version of these contracts' },
      400,
    );
  const order = mergeVersionOrder(versions, executed);

  for (const v of order)
    await client.mutation({
      updateDocumentVersion: {
        __args: {
          id: v.id,
          data: {
            contractId: keep,
            versionNumber: v.versionNumber,
            name: v.name,
            ...(v.id === executed ? { source: 'SIGNED' as const } : {}),
          },
        },
        id: true,
      },
    });
  const moved = { contractId: { in: merge } };
  await client.mutation({
    updateDocumentClauses: {
      __args: { filter: moved, data: { contractId: keep } },
      id: true,
    },
  });
  await client.mutation({
    updateDocumentEntities: {
      __args: { filter: moved, data: { contractId: keep } },
      id: true,
    },
  });
  await client.mutation({
    updateExtractionProposals: {
      __args: { filter: moved, data: { contractId: keep } },
      id: true,
    },
  });
  await client.mutation({
    updateObligations: {
      __args: { filter: moved, data: { contractId: keep } },
      id: true,
    },
  });
  await client.mutation({
    updateMigrationItems: {
      __args: { filter: moved, data: { contractId: keep } },
      id: true,
    },
  });
  for (const id of merge)
    await client.mutation({ deleteContract: { __args: { id }, id: true } });

  const actor = await describeActor(event, context);
  await recordDocumentEvent(
    {
      eventType: 'CONTRACTS_MERGED',
      name: `Contracts merged · ${merge.length + 1} copies, ${order.length} versions`,
      actor: actor.actor,
      contractId: keep,
      documentVersionId: executed,
      detail: {
        merged: merge.map((id) => ({ id, name: found.get(id)?.name ?? '' })),
        executedVersionId: executed,
        versions: order.map((v) => v.name),
      },
    },
    client,
  );
  return { keepContractId: keep, merged: merge.length, versions: order };
};

export default defineLogicFunction({
  universalIdentifier: '4b65f75b-89cc-43ad-8ead-aecb25fb225d',
  name: 'migration-groups-merge',
  description:
    'Merge copies of one document into a single contract as a person confirmed: versions, clauses, facts, proposals and obligations move; the executed copy becomes the latest version; administrators only',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/groups/merge',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
