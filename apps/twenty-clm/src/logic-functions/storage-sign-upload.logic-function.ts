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

type Input = { contractId?: string; fileName?: string; contentType?: string };

const UPLOAD_URL_TTL_SECONDS = 15 * 60;

/** Mint a presigned PUT so the browser uploads straight to the versioned bucket. The record is created afterwards by versions/create. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { contractId, fileName, contentType } = routeBody<Input>(event);

  if (!contractId || !fileName) {
    return new Response(
      JSON.stringify({ error: 'contractId and fileName are required' }),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }
  try {
    await assertCallerCanUpdate(event, 'contract', contractId, context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  const config = readStorageConfig();
  const storageKey = buildStorageKey(contractId, fileName, randomUUID());
  const uploadUrl = await getSignedUrl(
    createS3Client(config, 'public'),
    new PutObjectCommand({
      Bucket: config.bucketVersions,
      Key: storageKey,
      ContentType: contentType || 'application/octet-stream',
    }),
    { expiresIn: UPLOAD_URL_TTL_SECONDS },
  );

  return { uploadUrl, storageKey, expiresInSeconds: UPLOAD_URL_TTL_SECONDS };
};

export default defineLogicFunction({
  universalIdentifier: '65e75364-ce58-4ed5-a414-d531288411cb',
  name: 'storage-sign-upload',
  description:
    'Presigned upload URL into the versioned bucket for a contract file',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: '/storage/sign-upload',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
