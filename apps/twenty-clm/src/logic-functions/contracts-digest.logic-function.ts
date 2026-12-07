import { defineLogicFunction } from 'twenty-sdk/define';

import { digestVersion } from 'src/clauses/digest-version.service';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { respondToModelPass } from 'src/utils/model-pass-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };

/** POST /s/contracts/digest: digest one version with the configured model and propose the contract fields it supports. */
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
  return respondToModelPass(() => digestVersion(documentVersionId), {
    off: 'The digest needs AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.',
  });
};

export default defineLogicFunction({
  universalIdentifier: 'a26000f6-4670-4839-90fd-0acd1fd005de',
  name: 'contracts-digest',
  description:
    'Write a cited digest of a document version and propose the contract fields it supports, cross-checked against the clause facts',
  timeoutSeconds: 180,
  handler,
  httpRouteTriggerSettings: {
    path: '/contracts/digest',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
