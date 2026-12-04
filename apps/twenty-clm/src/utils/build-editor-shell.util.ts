import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { signOnlyofficeToken } from 'src/onlyoffice-client/sign-onlyoffice-token';
import { createS3Client } from 'src/s3-client/create-s3-client';
import { type EditorConfig } from 'src/types/editor-config';
import { type EditorSession } from 'src/types/editor-session';
import { type OnlyofficeEditorConfig } from 'src/types/onlyoffice-editor-config';
import { type StorageConfig } from 'src/types/storage-config';
import { buildOnlyofficeConfig } from 'src/utils/build-onlyoffice-config.util';
import { renderEditorShellHtml } from 'src/utils/render-editor-shell-html.util';
import { signSessionToken } from 'src/utils/sign-session-token.util';

const DOCUMENT_URL_TTL_SECONDS = 60 * 60;
const CALLBACK_TTL_SECONDS = 24 * 60 * 60;

/**
 * Everything needed to mount OnlyOffice on one version: a self-contained HTML page, the signed config, and a standalone URL.
 * the document presigned for the OnlyOffice server, the callback carrying a session token,
 * and the whole config signed with the OnlyOffice secret. Runs as the app.
 * Throws 'NOT_FOUND' when the version has no stored file.
 */
type EditorShell = { html: string; config: OnlyofficeEditorConfig; standaloneUrl: string };

/** Standalone page on the OnlyOffice origin (services/editor-shell/shell.html) that reads the signed config from the URL fragment. */
const standaloneUrl = (onlyofficePublicUrl: string, config: OnlyofficeEditorConfig): string =>
  `${onlyofficePublicUrl}/web-apps/apps/clm/shell.html#${Buffer.from(encodeURIComponent(JSON.stringify(config))).toString('base64')}`;

export const buildEditorShell = async (session: EditorSession, editor: EditorConfig, storage: StorageConfig): Promise<EditorShell> => {
  const { documentVersion } = await new CoreApiClient({ runAs: 'application' }).query({
    documentVersion: { __args: { filter: { id: { eq: session.documentVersionId } } }, id: true, fileName: true, sha256: true, storageKey: true, isLocked: true },
  });
  if (!documentVersion?.storageKey) throw new Error('NOT_FOUND');

  // The OnlyOffice server fetches the document itself, from the same network side as Twenty: sign for the internal endpoint.
  const documentUrl = await getSignedUrl(
    createS3Client(storage, 'internal'),
    new GetObjectCommand({ Bucket: documentVersion.isLocked ? storage.bucketSigned : storage.bucketVersions, Key: documentVersion.storageKey }),
    { expiresIn: DOCUMENT_URL_TTL_SECONDS },
  );
  const callbackSession = await signSessionToken(session, editor.onlyofficeJwtSecret, CALLBACK_TTL_SECONDS);
  const config = buildOnlyofficeConfig({
    documentVersionId: documentVersion.id,
    sha256: documentVersion.sha256 ?? '',
    fileName: documentVersion.fileName ?? session.fileName,
    documentUrl,
    callbackUrl: `${editor.callbackBaseUrl}/s/editor/callback?session=${encodeURIComponent(callbackSession)}`,
    userName: session.userName,
  });
  if (documentVersion.isLocked) {
    config.editorConfig.mode = 'view';
    config.document.permissions.edit = false;
  }
  config.token = await signOnlyofficeToken(config as unknown as Record<string, unknown>, editor.onlyofficeJwtSecret);

  return { html: renderEditorShellHtml(editor.onlyofficePublicUrl, JSON.stringify(config)), config, standaloneUrl: standaloneUrl(editor.onlyofficePublicUrl, config) };
};
