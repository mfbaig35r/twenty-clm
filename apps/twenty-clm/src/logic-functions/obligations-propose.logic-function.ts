import { defineLogicFunction } from 'twenty-sdk/define';

import { proposeVersionObligations } from 'src/clauses/propose-version-obligations.service';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { respondToModelPass } from 'src/utils/model-pass-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };

/** POST /s/obligations/propose: read the obligations of one version with the configured model and propose them on the contract. */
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
  return respondToModelPass(
    () => proposeVersionObligations(documentVersionId),
    {
      off: 'Obligation proposals need AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.',
    },
  );
};

export default defineLogicFunction({
  universalIdentifier: 'd5a3b14d-df16-4876-9a74-e718ede36867',
  name: 'obligations-propose',
  description:
    'Read the obligations in a document version with the configured model and propose them on the contract, each citing its clause',
  timeoutSeconds: 180,
  handler,
  httpRouteTriggerSettings: {
    path: '/obligations/propose',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
