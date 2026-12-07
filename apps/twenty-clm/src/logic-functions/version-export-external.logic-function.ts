import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { buildStorageKey } from 'src/utils/build-storage-key.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { storeDocumentVersion } from 'src/utils/store-document-version.util';
import { stripInternalComments } from 'src/utils/strip-internal-comments.util';

type Input = {
  documentVersionId?: string;
  stripAllComments?: boolean;
  authorPrefix?: string;
};

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const bad = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * RED-5. Make the copy that goes to the other side: internal comments and the add-in's marker part removed,
 * the redline kept, stored as its own version with source EXPORTED so what left the house is on record.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  if (!input.documentVersionId) return bad('documentVersionId is required');

  const client = new CoreApiClient({ runAs: 'application' });
  // The single-record query throws on an unknown id rather than returning null.
  const documentVersion = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: input.documentVersionId } } },
        id: true,
        name: true,
        versionNumber: true,
        fileName: true,
        fileType: true,
        storageKey: true,
        contractId: true,
        isLocked: true,
      },
    })
    .then((result) => result.documentVersion)
    .catch(() => null);
  if (!documentVersion?.storageKey || !documentVersion.contractId)
    return bad('Document version not found', 404);
  try {
    await assertCallerCanUpdate(
      event,
      'contract',
      documentVersion.contractId,
      context,
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const fileName = documentVersion.fileName ?? 'document.docx';
  if (!(
    documentVersion.fileType === DOCX ||
    fileName.toLowerCase().endsWith('.docx')
  ))
    return bad('Only .docx versions can be exported for a counterparty', 422);

  const storage = readStorageConfig();
  const s3 = createS3Client(storage, 'internal');
  const object = await s3.send(
    new GetObjectCommand({
      Bucket: documentVersion.isLocked
        ? storage.bucketSigned
        : storage.bucketVersions,
      Key: documentVersion.storageKey,
    }),
  );
  const source = await readObjectBytes(object, documentVersion.storageKey);
  const stripped = stripInternalComments(source, {
    stripAllComments: input.stripAllComments === true,
    ...(input.authorPrefix ? { authorPrefix: input.authorPrefix } : {}),
  });

  const exportName =
    fileName.replace(/\.docx$/i, '') + ' (counterparty copy).docx';
  const storageKey = buildStorageKey(
    documentVersion.contractId,
    exportName,
    randomUUID(),
  );
  await s3.send(
    new PutObjectCommand({
      Bucket: storage.bucketVersions,
      Key: storageKey,
      Body: stripped.bytes,
      ContentType: DOCX,
    }),
  );
  const removedLabel =
    stripped.removed.length === 1
      ? '1 internal comment'
      : `${stripped.removed.length} internal comments`;
  const version = await storeDocumentVersion(s3, storage, {
    ...(await describeActor(event, context)),
    contractId: documentVersion.contractId,
    storageKey,
    fileName: exportName,
    contentType: DOCX,
    source: 'EXPORTED',
    authoringSurface: 'GENERATED',
    note: `Counterparty copy of v${documentVersion.versionNumber ?? '?'}: ${removedLabel} removed, ${stripped.kept} kept`,
  });
  await recordDocumentEvent({
    eventType: 'EXPORT_CREATED',
    name: `Counterparty copy · ${version.name}`,
    ...(await describeActor(event, context)),
    contractId: documentVersion.contractId,
    documentVersionId: version.id,
    detail: {
      sourceVersionId: documentVersion.id,
      removed: stripped.removed,
      kept: stripped.kept,
      removedParts: stripped.removedParts,
      stripAllComments: input.stripAllComments === true,
    },
  });

  return {
    documentVersionId: version.id,
    versionNumber: version.versionNumber,
    name: version.name,
    removed: stripped.removed,
    kept: stripped.kept,
    removedParts: stripped.removedParts,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'b23ba953-4ec5-4259-bda4-0f510085ec1c',
  name: 'version-export-external',
  description:
    'Create the counterparty copy of a version: internal comments stripped, redline kept',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/versions/export-external',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
