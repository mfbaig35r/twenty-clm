import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { buildEditorShell } from 'src/utils/build-editor-shell.util';
import { readEditorConfig } from 'src/utils/read-editor-config.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { signSessionToken } from 'src/utils/sign-session-token.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { documentVersionId?: string };

const SESSION_TTL_SECONDS = 10 * 60;

/**
 * Open a browser-editor session on one version. Returns the editor shell as HTML for the Editor tab
 * to frame via srcdoc, plus a standalone URL. The session token lets the unauthenticated shell and
 * callback routes know which version is meant.
 */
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
        fileName: true,
        contractId: true,
        isLocked: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!documentVersion?.contractId) {
    return new Response(
      JSON.stringify({ error: 'Document version not found' }),
      { status: 404, headers: { 'content-type': 'application/json' } },
    );
  }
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

  const editor = readEditorConfig();
  const who = await describeActor(event, context);
  const session = {
    documentVersionId,
    contractId: documentVersion.contractId,
    fileName: documentVersion.fileName ?? 'document.docx',
    userName: who.actor,
    memberId: who.actorMemberId ?? null,
  };
  const sessionToken = await signSessionToken(
    session,
    editor.onlyofficeJwtSecret,
    SESSION_TTL_SECONDS,
  );
  const base = (process.env.TWENTY_API_URL ?? '').replace(/\/$/, '');

  // standaloneUrl opens the editor on the OnlyOffice origin (not sandboxed). shellUrl is the /s/ route, usable once app routes run on a custom domain.
  const shell = await buildEditorShell(session, editor, readStorageConfig());

  await recordDocumentEvent({
    eventType: 'EDITOR_OPENED',
    name: `Editor opened · ${session.fileName}`,
    ...who,
    contractId: documentVersion.contractId,
    documentVersionId,
    detail: {
      readOnly: documentVersion.isLocked === true,
      documentKey: shell.config.document.key,
    },
  });

  return {
    standaloneUrl: shell.standaloneUrl,
    documentKey: shell.config.document.key,
    shellUrl: `${base}/s/editor/shell?session=${encodeURIComponent(sessionToken)}`,
    expiresInSeconds: SESSION_TTL_SECONDS,
    readOnly: documentVersion.isLocked === true,
    compareCandidates: shell.compareCandidates.map((c) => c.label),
  };
};

export default defineLogicFunction({
  universalIdentifier: '3f09c30b-3e10-44f2-8643-fd9e84eebdce',
  name: 'editor-session',
  description:
    'Start a browser-editor session on a document version and return the shell URL to frame',
  timeoutSeconds: 10,
  handler,
  httpRouteTriggerSettings: {
    path: '/editor/session',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
