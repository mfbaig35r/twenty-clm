import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { buildEditorShell } from 'src/utils/build-editor-shell.util';
import { readEditorConfig } from 'src/utils/read-editor-config.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { errorMessage } from 'src/utils/error-message.util';
import { escapeHtml } from 'src/utils/escape-html.util';
import { verifySessionToken } from 'src/utils/verify-session-token.util';

const html = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

/**
 * GET /s/editor/shell?session=…  Standalone editor page for one version.
 * Note: under Twenty's /s/ host this page is served sandboxed (opaque origin), which breaks OnlyOffice's own
 * same-origin requests. The Editor tab therefore embeds the same HTML through srcdoc instead; this route is
 * for deployments that serve app routes from a validated custom domain, where there is no sandbox.
 */
const handler = async (event: RoutePayload) => {
  const token = event.queryStringParameters?.session;
  if (!token) return html('<p>Missing editor session.</p>', 400);

  const editor = readEditorConfig();
  let session;
  try {
    session = await verifySessionToken(token, editor.onlyofficeJwtSecret);
  } catch {
    return html(
      '<p>This editor session has expired. Close the tab and open the editor again.</p>',
      401,
    );
  }

  try {
    return html(
      (await buildEditorShell(session, editor, readStorageConfig())).html,
    );
  } catch (error) {
    return errorMessage(error) === 'NOT_FOUND'
      ? html('<p>Document version not found.</p>', 404)
      : html(`<p>${escapeHtml(errorMessage(error))}</p>`, 500);
  }
};

export default defineLogicFunction({
  universalIdentifier: 'a0ac6f2e-8590-4162-9991-a89256835d79',
  name: 'editor-shell',
  description:
    'HTML page that mounts the OnlyOffice editor for one document version',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: {
    path: '/editor/shell',
    httpMethod: 'GET',
    isAuthRequired: false,
  },
});
