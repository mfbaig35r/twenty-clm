import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { proposeVersionObligations } from 'src/clauses/propose-version-obligations.util';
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

/** POST /s/obligations/propose: read a version's obligations with the configured model and propose them on the contract. */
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
    result = await proposeVersionObligations(documentVersionId);
  } catch (error) {
    if (/API \d{3}/.test((error as Error).message))
      return json({ error: (error as Error).message.slice(0, 600) }, 502);
    throw error;
  }
  if (result.status === 'off')
    return json(
      {
        error:
          'Obligation proposals need AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.',
      },
      409,
    );
  if (result.status === 'not-found')
    return json({ error: 'Document version not found' }, 404);
  if (result.status === 'no-clauses')
    return json(
      { error: 'Cut the version into clauses first (POST /s/clauses/index)' },
      409,
    );
  if (result.status === 'not-latest')
    return json(
      {
        error:
          'Obligations are read from the latest version of a contract; this is an older one',
      },
      409,
    );
  return result;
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
