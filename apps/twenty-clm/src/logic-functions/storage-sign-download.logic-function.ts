import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { documentVersionId?: string };

const DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

/** Short-lived presigned GET for one document version. The caller's own read permission on the record is what gates this. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { documentVersionId } = routeBody<Input>(event);

  if (!documentVersionId) {
    return new Response(
      JSON.stringify({ error: 'documentVersionId is required' }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  const client = new CoreApiClient();
  const { documentVersion } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        storageKey: true,
        fileName: true,
        fileType: true,
        isLocked: true,
        contractId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));

  if (!documentVersion?.storageKey) {
    return new Response(
      JSON.stringify({ error: 'Document version not found' }),
      { status: 404, headers: { 'content-type': 'application/json' } },
    );
  }

  const config = readStorageConfig();
  const downloadUrl = await getSignedUrl(
    createS3Client(config, 'public'),
    new GetObjectCommand({
      Bucket: documentVersion.isLocked
        ? config.bucketSigned
        : config.bucketVersions,
      Key: documentVersion.storageKey,
      ResponseContentDisposition: `attachment; filename="${(documentVersion.fileName ?? 'document').replace(/"/g, '')}"`,
    }),
    { expiresIn: DOWNLOAD_URL_TTL_SECONDS },
  );

  await recordDocumentEvent({
    eventType: 'VERSION_DOWNLOADED',
    name: `Downloaded · ${documentVersion.fileName ?? 'document'}`,
    ...(await describeActor(event, context)),
    contractId: documentVersion.contractId ?? null,
    documentVersionId: documentVersion.id,
    detail: {
      fileName: documentVersion.fileName,
      locked: documentVersion.isLocked === true,
    },
  });

  return {
    downloadUrl,
    fileName: documentVersion.fileName,
    expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'd9b416c8-18a9-43e4-9b28-6ded4a9b31bd',
  name: 'storage-sign-download',
  description: 'Presigned download URL for a document version',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: '/storage/sign-download',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
