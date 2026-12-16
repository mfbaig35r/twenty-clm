import { GetObjectCommand } from '@aws-sdk/client-s3';
import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { errorMessage } from 'src/utils/error-message.util';
import { extractDocumentText } from 'src/utils/extract-document-text.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { routeBody } from 'src/utils/route-body.util';

type Input = { contractId?: string; force?: boolean };

/**
 * Extract search text for versions stored before extraction existed (or for all with force).
 * Optionally scoped to one contract. Safe to re-run.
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
  const { contractId, force } = routeBody<Input>(event);
  const client = new CoreApiClient({ runAs: 'application' });
  const storage = readStorageConfig();
  const s3 = createS3Client(storage, 'internal');
  const summary = { scanned: 0, indexed: 0, empty: 0, failed: 0 };

  const versions = await pageAll((after) =>
    client
      .query({
        documentVersions: {
          __args: {
            ...(contractId
              ? { filter: { contractId: { eq: contractId } } }
              : {}),
            first: PAGE,
            after,
          },
          edges: {
            node: {
              id: true,
              storageKey: true,
              fileName: true,
              fileType: true,
              extractedText: true,
              isLocked: true,
            },
          },
          pageInfo: PAGE_INFO,
        },
      })
      .then((r) => r.documentVersions),
  );
  const failures: string[] = [];
  for (const { node } of versions) {
    summary.scanned += 1;
    if (!node.storageKey || (!force && node.extractedText)) continue;
    try {
      const object = await s3.send(
        new GetObjectCommand({
          Bucket: node.isLocked ? storage.bucketSigned : storage.bucketVersions,
          Key: node.storageKey,
        }),
      );
      const text = await extractDocumentText(
        await readObjectBytes(object, node.storageKey),
        node.fileType ?? '',
        node.fileName ?? '',
      );
      if (!text) {
        summary.empty += 1;
        continue;
      }
      await client.mutation({
        updateDocumentVersion: {
          __args: { id: node.id, data: { extractedText: text } },
          id: true,
        },
      });
      summary.indexed += 1;
    } catch (error) {
      // One unreadable file must not stop the sweep, but the caller is told which ones failed and why.
      summary.failed += 1;
      failures.push(
        `${node.fileName ?? node.id}: ${errorMessage(error).slice(0, 120)}`,
      );
    }
  }
  return { ...summary, failures: failures.slice(0, 20) };
};

export default defineLogicFunction({
  universalIdentifier: '535e7e53-c517-45aa-8d64-1c5e1ac9e71f',
  name: 'version-reindex',
  description:
    'Extract search text for stored document versions that do not have it yet',
  timeoutSeconds: 600,
  handler,
  httpRouteTriggerSettings: {
    path: '/versions/reindex',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
