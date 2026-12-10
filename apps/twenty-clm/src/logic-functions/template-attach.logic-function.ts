import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { extractPlaceholders } from 'src/utils/extract-placeholders.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  asCaller,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { storageKeyBelongsTo } from 'src/utils/build-storage-key.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

type Input = { templateId?: string; storageKey?: string; fileName?: string };

/** After the browser uploaded a template file: read it back, list its {placeholders}, and point the Template record at it. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { templateId, storageKey, fileName } = routeBody<Input>(event);
  if (!templateId || !storageKey || !fileName) {
    return new Response(
      JSON.stringify({
        error: 'templateId, storageKey and fileName are required',
      }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }
  if (!storageKeyBelongsTo(storageKey, 'templates', templateId)) {
    return new Response(
      JSON.stringify({
        error: "storageKey must be one this template's upload was signed for",
      }),
      { status: 403, headers: { 'content-type': 'application/json' } },
    );
  }
  let caller: CoreApiClient;
  try {
    caller = callerClient(event, 'template', context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const config = readStorageConfig();
  const object = await createS3Client(config, 'internal').send(
    new GetObjectCommand({ Bucket: config.bucketVersions, Key: storageKey }),
  );
  const bytes = await readObjectBytes(object, storageKey);
  const placeholders = extractPlaceholders(bytes);

  try {
    await asCaller('template', () =>
      caller.mutation({
        updateTemplate: {
          __args: {
            id: templateId,
            data: {
              storageKey,
              variables: { fileName, placeholders, sizeBytes: bytes.length },
            },
          },
          id: true,
        },
      }),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  await recordDocumentEvent({
    eventType: 'TEMPLATE_ATTACHED',
    name: `Template file attached · ${fileName}`,
    ...(await describeActor(event, context)),
    detail: { templateId, fileName, sizeBytes: bytes.length, placeholders },
  });

  return {
    templateId,
    storageKey,
    fileName,
    placeholders,
    sizeBytes: bytes.length,
  };
};

export default defineLogicFunction({
  universalIdentifier: '9ca800f2-4fc6-402e-a2ca-9436efbd0f11',
  name: 'template-attach',
  description:
    'Attach an uploaded .docx to a Template and record the placeholders it uses',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/templates/attach',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
