import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { type Readable } from 'node:stream';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { hashStream } from 'src/utils/hash-stream.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { routeBody } from 'src/utils/route-body.util';
import { versionLabel } from 'src/utils/version-label.util';

type Input = {
  contractId?: string;
  storageKey?: string;
  fileName?: string;
  contentType?: string;
  source?: 'INTERNAL' | 'COUNTERPARTY' | 'EXPORTED' | 'SIGNED';
  authoringSurface?: 'UPLOAD' | 'GENERATED' | 'WORD_ADDIN' | 'BROWSER_EDITOR' | 'SIGNATURE' | 'MIGRATION';
  note?: string;
};

const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { 'content-type': 'application/json' } });

/**
 * Turn an uploaded object into a Document Version record: hash the stored bytes, size them,
 * take the next version number for the contract, and write the record as the app.
 * Document Version is app-write-only (disabledObjectPermissionActions), so this is the only door.
 */
const handler = async (event: RoutePayload) => {
  const input = routeBody<Input>(event);

  if (!input.contractId || !input.storageKey || !input.fileName) {
    return bad('contractId, storageKey and fileName are required');
  }

  const config = readStorageConfig();
  const s3 = createS3Client(config, 'internal');
  const object = await s3.send(new GetObjectCommand({ Bucket: config.bucketVersions, Key: input.storageKey }));

  if (!object.Body) {
    return bad('Uploaded object not found in the versions bucket', 404);
  }

  const { sha256, sizeBytes } = await hashStream(object.Body as Readable);
  const client = new CoreApiClient({ runAs: 'application' });
  const existing = await client.query({
    documentVersions: {
      __args: { filter: { contractId: { eq: input.contractId } }, orderBy: [{ versionNumber: 'DescNullsLast' }], first: 1 },
      edges: { node: { versionNumber: true } },
    },
  });
  const versionNumber = (existing.documentVersions?.edges?.[0]?.node?.versionNumber ?? 0) + 1;

  const created = await client.mutation({
    createDocumentVersion: {
      __args: {
        data: {
          name: versionLabel(versionNumber, input.fileName),
          versionNumber,
          fileName: input.fileName,
          fileType: input.contentType ?? object.ContentType ?? 'application/octet-stream',
          sizeBytes,
          storageKey: input.storageKey,
          sha256,
          source: input.source ?? 'INTERNAL',
          authoringSurface: input.authoringSurface ?? 'UPLOAD',
          note: input.note ?? '',
          contractId: input.contractId,
        },
      },
      id: true,
      name: true,
      versionNumber: true,
      sha256: true,
      sizeBytes: true,
    },
  });

  return created.createDocumentVersion;
};

export default defineLogicFunction({
  universalIdentifier: '6778eed9-03ce-4527-8c20-b2d4fc4d1819',
  name: 'version-create',
  description: 'Hash an uploaded file and record it as the next Document Version of a contract',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: { path: '/versions/create', httpMethod: 'POST', isAuthRequired: true },
});
