import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { pickExecuted } from 'src/migration/executed-copy.util';
import { proposeParents } from 'src/migration/family-links.util';
import { nearDuplicateGroups } from 'src/migration/near-duplicates.util';
import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { runId?: string };

// Versions carry up to 100,000 characters of text; fewer per page keeps each response small.
const TEXT_PAGE = 25;

/**
 * POST /s/migration/groups/candidates: what a person should decide about a run's created files. Merges: files whose
 * text is nearly the same (a draft and its signed copy), with the copy that reads as executed suggested. Links:
 * files that amend or work under another agreement, with the parent their opening names. Nothing is changed here;
 * /migration/groups/merge and /migration/groups/link apply what a person confirms. Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { runId } = routeBody<Input>(event);
  if (!runId) return jsonResponse({ error: 'runId is required' }, 400);
  const client = new CoreApiClient({ runAs: 'application' });

  const docs = (
    await pageAll((after) =>
      client
        .query({
          migrationItems: {
            __args: {
              filter: {
                migrationRunId: { eq: runId },
                outcome: { eq: 'CREATED' },
              },
              first: TEXT_PAGE,
              after,
            },
            edges: {
              node: {
                name: true,
                contractId: true,
                documentVersionId: true,
                contract: { name: true, parentContractId: true },
                documentVersion: {
                  extractedText: true,
                  fileType: true,
                  documentIntent: true,
                  versionNumber: true,
                },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.migrationItems),
    )
  )
    .map(({ node }) => node)
    .filter((n) => n.contractId && n.documentVersionId && n.contract)
    // After a merge several files share one contract: read each contract once, by its latest version.
    .sort(
      (a, b) =>
        (b.documentVersion?.versionNumber ?? 0) -
        (a.documentVersion?.versionNumber ?? 0),
    )
    .filter(
      (n, i, all) => all.findIndex((m) => m.contractId === n.contractId) === i,
    );
  const byContract = new Map(docs.map((d) => [d.contractId as string, d]));

  const merges = nearDuplicateGroups(
    docs.map((d) => ({
      id: d.contractId as string,
      text: d.documentVersion?.extractedText ?? '',
    })),
  ).map((group) => {
    const pick = pickExecuted(
      group.ids.map((id) => ({
        id,
        text: byContract.get(id)?.documentVersion?.extractedText ?? '',
        fileType: byContract.get(id)?.documentVersion?.fileType ?? '',
      })),
    );
    return {
      contracts: group.ids.map((id) => ({
        contractId: id,
        documentVersionId: byContract.get(id)?.documentVersionId ?? null,
        file: byContract.get(id)?.name ?? '',
        signals: pick.signals.find((s) => s.id === id)?.reasons ?? [],
      })),
      similarity: Math.min(...group.pairs.map((p) => p.similarity)),
      // Keep the executed copy's contract; with none suggested, a person picks.
      keepContractId: pick.executedId,
      executedVersionId: pick.executedId
        ? (byContract.get(pick.executedId)?.documentVersionId ?? null)
        : null,
    };
  });

  // A file merged away is not proposed as anyone's parent or child.
  const merged = new Set(
    merges.flatMap((m) =>
      m.contracts
        .map((c) => c.contractId)
        .filter((id) => id !== m.keepContractId),
    ),
  );
  const links = proposeParents(
    docs
      .filter(
        (d) =>
          !merged.has(d.contractId as string) && !d.contract?.parentContractId,
      )
      .map((d) => ({
        id: d.contractId as string,
        opening: (d.documentVersion?.extractedText ?? '').slice(0, 3000),
        intent: d.documentVersion?.documentIntent ?? null,
      })),
  ).map((p) => ({
    ...p,
    childFile: byContract.get(p.childId)?.name ?? '',
    parentFile: p.parentId ? (byContract.get(p.parentId)?.name ?? '') : null,
    candidateFiles: p.candidates.map((id) => byContract.get(id)?.name ?? id),
  }));

  return { files: docs.length, merges, links };
};

export default defineLogicFunction({
  universalIdentifier: 'fae6d00c-8c07-4daf-892e-c377a0d8808e',
  name: 'migration-groups-candidates',
  description:
    'Propose merges (near-duplicate files, executed copy suggested) and parent links (amendments, statements of work) for a migration run; changes nothing; administrators only',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/groups/candidates',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
