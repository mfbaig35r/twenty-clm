import { PutObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { verifyOnlyofficeToken } from 'src/onlyoffice-client/verify-onlyoffice-token';
import { createS3Client } from 'src/s3-client/create-s3-client';
import { buildStorageKey } from 'src/utils/build-storage-key.util';
import { readEditorConfig } from 'src/utils/read-editor-config.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { rewriteUrlOrigin } from 'src/utils/rewrite-url-origin.util';
import { storeDocumentVersion } from 'src/utils/store-document-version.util';
import { verifySessionToken } from 'src/utils/verify-session-token.util';

type CallbackBody = {
  status?: number;
  url?: string;
  key?: string;
  token?: string;
  forcesavetype?: number;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** OnlyOffice document status codes that carry a saved file. */
const SAVED_STATUSES = new Set([2, 6]);

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/**
 * POST /s/editor/callback?session=…  OnlyOffice calls this when a document is saved (status 2) or force-saved (6).
 * We verify both the OnlyOffice JWT and our own session token, pull the saved bytes, store them as a new
 * immutable version, and answer { error: 0 } so the server marks the save as delivered.
 */
const handler = async (event: RoutePayload) => {
  const editor = readEditorConfig();
  const body = (event.body ?? {}) as CallbackBody;

  // Twenty will not forward the Authorization header to routes; OnlyOffice also signs the body (body.token), which is what we verify.
  const onlyofficeToken = body.token;
  if (!onlyofficeToken)
    return json({ error: 1, message: 'Missing OnlyOffice token in body' }, 401);
  let claims: Record<string, unknown>;
  try {
    claims = (await verifyOnlyofficeToken(
      onlyofficeToken,
      editor.onlyofficeJwtSecret,
    )) as Record<string, unknown>;
  } catch {
    return json({ error: 1, message: 'Invalid OnlyOffice token' }, 401);
  }
  // The signed claims are authoritative over the raw body.
  const payload = { ...body, ...(claims as CallbackBody) };

  const sessionToken = event.queryStringParameters?.session;
  if (!sessionToken) return json({ error: 1, message: 'Missing session' }, 400);
  let session;
  try {
    session = await verifySessionToken(
      sessionToken,
      editor.onlyofficeJwtSecret,
    );
  } catch {
    return json({ error: 1, message: 'Invalid session' }, 401);
  }

  if (!SAVED_STATUSES.has(payload.status ?? 0) || !payload.url) {
    return json({ error: 0 });
  }

  const source = await fetch(
    rewriteUrlOrigin(payload.url, editor.onlyofficeInternalUrl),
  );
  if (!source.ok)
    return json(
      {
        error: 1,
        message: `Could not fetch saved document (${source.status})`,
      },
      502,
    );
  const bytes = Buffer.from(await source.arrayBuffer());

  const storage = readStorageConfig();
  const s3 = createS3Client(storage, 'internal');
  const extension = (session.fileName.split('.').pop() ?? 'docx').toLowerCase();
  const contentType =
    CONTENT_TYPE_BY_EXTENSION[extension] ?? 'application/octet-stream';
  const storageKey = buildStorageKey(
    session.contractId,
    session.fileName,
    randomUUID(),
  );
  await s3.send(
    new PutObjectCommand({
      Bucket: storage.bucketVersions,
      Key: storageKey,
      Body: bytes,
      ContentType: contentType,
    }),
  );

  const stored = await storeDocumentVersion(s3, storage, {
    actor: session.userName || 'Browser editor',
    actorMemberId: session.memberId ?? null,
    contractId: session.contractId,
    storageKey,
    fileName: session.fileName,
    contentType,
    source: 'INTERNAL',
    authoringSurface: 'BROWSER_EDITOR',
    note:
      payload.status === 6
        ? 'Force-saved from the browser editor'
        : 'Saved from the browser editor',
  });

  return json({
    error: 0,
    documentVersionId: stored.id,
    versionNumber: stored.versionNumber,
  });
};

export default defineLogicFunction({
  universalIdentifier: 'b55e2e83-8664-4800-b3ba-3cd65878e02a',
  name: 'editor-callback',
  description:
    'OnlyOffice save callback: stores the saved document as a new Document Version',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/editor/callback',
    httpMethod: 'POST',
    isAuthRequired: false,
    forwardedRequestHeaders: ['content-type'],
  },
});
