import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { type Readable } from 'node:stream';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { hashStream } from 'src/utils/hash-stream.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { documentVersionId?: string };

/** Re-hash the stored object and compare with the hash recorded at creation. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { documentVersionId } = routeBody<Input>(event);

  if (!documentVersionId) {
    return new Response(
      JSON.stringify({ error: 'documentVersionId is required' }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  const { documentVersion } = await new CoreApiClient()
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        storageKey: true,
        sha256: true,
        sizeBytes: true,
        isLocked: true,
        contractId: true,
        fileName: true,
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
  const object = await createS3Client(config, 'internal').send(
    new GetObjectCommand({
      Bucket: documentVersion.isLocked
        ? config.bucketSigned
        : config.bucketVersions,
      Key: documentVersion.storageKey,
    }),
  );
  const computed = await hashStream(object.Body as Readable);
  const ok =
    computed.sha256 === documentVersion.sha256 &&
    computed.sizeBytes === documentVersion.sizeBytes;
  await recordDocumentEvent({
    eventType: 'VERSION_VERIFIED',
    name: `${ok ? 'Verified' : 'VERIFY FAILED'} · ${documentVersion.fileName ?? 'document'}`,
    ...(await describeActor(event, context)),
    contractId: documentVersion.contractId ?? null,
    documentVersionId: documentVersion.id,
    detail: {
      ok,
      recordedSha256: documentVersion.sha256,
      computedSha256: computed.sha256,
    },
  });

  return {
    ok,
    recorded: {
      sha256: documentVersion.sha256,
      sizeBytes: documentVersion.sizeBytes,
    },
    computed,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'efb8c35b-1815-4302-9a0f-c06722b53e49',
  name: 'version-verify',
  description:
    'Check a stored file against the SHA-256 recorded on its Document Version',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/versions/verify',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
