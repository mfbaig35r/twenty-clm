import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

import { createS3Client } from 'src/s3-client/create-s3-client';
import { buildStorageKey } from 'src/utils/build-storage-key.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { type RunContext } from 'src/types/run-context';
import { routeBody } from 'src/utils/route-body.util';

type Input = { templateId?: string; fileName?: string };
const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Presigned PUT for a template .docx. Templates live under templates/<id>/… in the versioned bucket, beside contract files. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { templateId, fileName } = routeBody<Input>(event);
  if (!templateId || !fileName) {
    return new Response(
      JSON.stringify({ error: 'templateId and fileName are required' }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }
  try {
    await assertCallerCanUpdate(event, 'template', templateId, context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const config = readStorageConfig();
  const storageKey = buildStorageKey(
    templateId,
    fileName,
    randomUUID(),
  ).replace(/^contracts\//, 'templates/');
  const uploadUrl = await getSignedUrl(
    createS3Client(config, 'public'),
    new PutObjectCommand({
      Bucket: config.bucketVersions,
      Key: storageKey,
      ContentType: DOCX,
    }),
    { expiresIn: 900 },
  );
  return { uploadUrl, storageKey, expiresInSeconds: 900 };
};

export default defineLogicFunction({
  universalIdentifier: '996fe43c-f956-4421-a56e-da6df2cf020b',
  name: 'template-sign-upload',
  description: 'Presigned upload URL for a template .docx',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: '/templates/sign-upload',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
