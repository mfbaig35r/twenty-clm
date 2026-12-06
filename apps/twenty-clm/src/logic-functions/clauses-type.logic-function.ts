import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** POST /s/clauses/type: ask the configured model to type the clauses of one version that the rules left as Other. */
const handler = async (event: unknown) => {
  const { documentVersionId } = routeBody<Input>(event);
  if (!documentVersionId) return json({ error: 'documentVersionId is required' }, 400);
  const result = await typeVersionClausesWithModel(documentVersionId);
  if (result.status === 'off') return json({ error: 'Model typing needs AI_PROVIDER=anthropic and AI_API_KEY under Settings > Apps > Twenty CLM > Variables. The stub provider has no model.' }, 409);
  if (result.status === 'not-found') return json({ error: 'Document version not found' }, 404);
  return result;
};

export default defineLogicFunction({
  universalIdentifier: 'c6d7e8f9-a0b1-4c2d-8e3f-5a6b7c8d9e0f',
  name: 'clauses-type',
  description: 'Type the clauses the rules left as Other, with the configured model; only ever fills an Other',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: { path: '/clauses/type', httpMethod: 'POST', isAuthRequired: true },
});
