import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.util';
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

/** POST /s/clauses/type: ask the configured model to name a subject for each clause of one version and fill the types the rules left as Other. */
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
    result = await typeVersionClausesWithModel(documentVersionId);
  } catch (error) {
    // A provider error is the caller's to read, not a 500: the message names the provider and its status.
    if (/API \d{3}/.test((error as Error).message))
      return json({ error: (error as Error).message.slice(0, 600) }, 502);
    throw error;
  }
  if (result.status === 'off')
    return json(
      {
        error:
          'Model typing needs AI_PROVIDER=anthropic and AI_API_KEY under Settings > Apps > Twenty CLM > Variables. The stub provider has no model.',
      },
      409,
    );
  if (result.status === 'not-found')
    return json({ error: 'Document version not found' }, 404);
  return result;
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
