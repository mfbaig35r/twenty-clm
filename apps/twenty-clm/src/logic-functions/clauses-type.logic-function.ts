import { defineLogicFunction } from 'twenty-sdk/define';

import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.service';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdateVersionContract,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { respondToModelPass } from 'src/utils/model-pass-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };

/** POST /s/clauses/type: ask the configured model to name a subject for each clause of one version and fill the types the rules left as Other. */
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
    () => typeVersionClausesWithModel(documentVersionId),
    {
      off: 'Model typing needs AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Variables. The stub provider has no model.',
    },
  );
};

export default defineLogicFunction({
  universalIdentifier: '98e945f6-cc38-42af-aa45-d947adce11f8',
  name: 'clauses-type',
  description:
    'Name a subject for every clause of a version with the configured model, and fill the types the rules left as Other',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/type',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
