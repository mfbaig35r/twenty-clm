import { defineLogicFunction } from 'twenty-sdk/define';

import { resolveVersionParties } from 'src/clauses/resolve-version-parties.service';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { respondToModelPass } from 'src/utils/model-pass-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };

/** POST /s/parties/resolve: the configured model names the parties of one version from its opening, with roles and aliases. */
const handler = async (event: unknown, context?: RunContext) => {
  const { documentVersionId } = routeBody<Input>(event);
  if (!documentVersionId)
    return jsonResponse({ error: 'documentVersionId is required' }, 400);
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
  return respondToModelPass(() => resolveVersionParties(documentVersionId), {
    off: 'Party resolution needs AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.',
  });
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
