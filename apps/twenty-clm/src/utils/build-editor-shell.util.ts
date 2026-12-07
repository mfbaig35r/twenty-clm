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
export type CompareCandidate = {
  label: string;
  title: string;
  fileType: string;
  url: string;
  tokenCompare: string;
  tokenRevised: string;
};
type EditorShell = {
  html: string;
  config: OnlyofficeEditorConfig;
  standaloneUrl: string;
  compareCandidates: CompareCandidate[];
};

/** Standalone page on the OnlyOffice origin (services/editor-shell/shell.html) that reads the signed config from the URL fragment. */
const standaloneUrl = (
  onlyofficePublicUrl: string,
  config: OnlyofficeEditorConfig,
  compareCandidates: CompareCandidate[],
): string =>
  `${onlyofficePublicUrl}/web-apps/apps/clm/shell.html#${Buffer.from(encodeURIComponent(JSON.stringify({ config, compareCandidates }))).toString('base64')}`;

/**
 * RED-4 in the browser: the other versions of the same contract, each presigned for the OnlyOffice server and
 * signed as a compare request, so the shell can answer the editor's "compare with a document from storage" prompt.
 */
const buildCompareCandidates = async (
  contractId: string,
  currentVersionId: string,
  editor: EditorConfig,
  storage: StorageConfig,
): Promise<CompareCandidate[]> => {
  const { documentVersions } = await new CoreApiClient({
    runAs: 'application',
  }).query({
    documentVersions: {
      __args: {
        filter: { contractId: { eq: contractId } },
        orderBy: [{ versionNumber: 'DescNullsLast' }],
        first: 25,
      },
      edges: {
        node: {
          id: true,
          versionNumber: true,
          fileName: true,
          storageKey: true,
          isLocked: true,
          source: true,
        },
      },
    },
  });
  const s3 = createS3Client(storage, 'internal');
  const candidates: CompareCandidate[] = [];
  for (const { node } of documentVersions?.edges ?? []) {
    if (
      node.id === currentVersionId ||
      !node.storageKey ||
      !(node.fileName ?? '').toLowerCase().endsWith('.docx')
    )
      continue;
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: node.isLocked ? storage.bucketSigned : storage.bucketVersions,
        Key: node.storageKey,
      }),
      { expiresIn: DOCUMENT_URL_TTL_SECONDS },
    );
    const title = node.fileName ?? 'document.docx';
    candidates.push({
      label: `v${node.versionNumber ?? '?'} · ${title}${node.source ? ` (${node.source.toLowerCase()})` : ''}`,
      title,
      fileType: 'docx',
      url,
      tokenCompare: await signOnlyofficeToken(
        { c: 'compare', fileType: 'docx', url, title },
        editor.onlyofficeJwtSecret,
      ),
      tokenRevised: await signOnlyofficeToken(
        { fileType: 'docx', url, title },
        editor.onlyofficeJwtSecret,
      ),
    });
  }
  return candidates;
};

export const buildEditorShell = async (
  session: EditorSession,
  editor: EditorConfig,
  storage: StorageConfig,
): Promise<EditorShell> => {
  const { documentVersion } = await new CoreApiClient({
    runAs: 'application',
  }).query({
    documentVersion: {
      __args: { filter: { id: { eq: session.documentVersionId } } },
      id: true,
      fileName: true,
      sha256: true,
      storageKey: true,
      isLocked: true,
    },
  });
  if (!documentVersion?.storageKey) throw new Error('NOT_FOUND');

  // The OnlyOffice server fetches the document itself, from the same network side as Twenty: sign for the internal endpoint.
  const documentUrl = await getSignedUrl(
    createS3Client(storage, 'internal'),
    new GetObjectCommand({
      Bucket: documentVersion.isLocked
        ? storage.bucketSigned
        : storage.bucketVersions,
      Key: documentVersion.storageKey,
    }),
    { expiresIn: DOCUMENT_URL_TTL_SECONDS },
  );
  const callbackSession = await signSessionToken(
    session,
    editor.onlyofficeJwtSecret,
    CALLBACK_TTL_SECONDS,
  );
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
  config.token = await signOnlyofficeToken(
    config as unknown as Record<string, unknown>,
    editor.onlyofficeJwtSecret,
  );
  const compareCandidates = await buildCompareCandidates(
    session.contractId,
    documentVersion.id,
    editor,
    storage,
  );

  return {
    html: renderEditorShellHtml(
      editor.onlyofficePublicUrl,
      JSON.stringify(config),
    ),
    config,
    standaloneUrl: standaloneUrl(
      editor.onlyofficePublicUrl,
      config,
      compareCandidates,
    ),
    compareCandidates,
  };
};
