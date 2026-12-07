import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { resolveVersionParties } from 'src/clauses/resolve-version-parties.util';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** POST /s/parties/resolve: the configured model names the parties of one version from its opening, with roles and aliases. */
const handler = async (event: unknown, context?: RunContext) => {
  const { documentVersionId } = routeBody<Input>(event);
  if (!documentVersionId)
    return json({ error: 'documentVersionId is required' }, 400);
  // The caller must be allowed to change the version's contract; the work itself runs as the app.
  try {
    await assertCallerCanUpdateVersionContract(
      event as { userWorkspaceId?: string | null },
      documentVersionId,
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
  let result;
  try {
    result = await resolveVersionParties(documentVersionId);
  } catch (error) {
    if (/API \d{3}/.test((error as Error).message))
      return json({ error: (error as Error).message.slice(0, 600) }, 502);
    throw error;
  }
  if (result.status === 'off')
    return json(
      {
        error:
          'Party resolution needs AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.',
      },
      409,
    );
  if (result.status === 'not-found')
    return json({ error: 'Document version not found' }, 404);
  return result;
};

export default defineLogicFunction({
  universalIdentifier: '61aef8de-09ea-4862-9644-5fb0221f50d4',
  name: 'parties-resolve',
  description:
    'Name the parties of a document version from its opening, with roles and aliases, using the configured model',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/parties/resolve',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
