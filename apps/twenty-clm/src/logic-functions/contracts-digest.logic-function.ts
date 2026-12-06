import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { digestVersion } from 'src/clauses/digest-version.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { documentVersionId?: string };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** POST /s/contracts/digest: digest one version with the configured model and propose the contract fields it supports. */
const handler = async (event: unknown) => {
  const { documentVersionId } = routeBody<Input>(event);
  if (!documentVersionId) return json({ error: 'documentVersionId is required' }, 400);
  let result;
  try {
    result = await digestVersion(documentVersionId);
  } catch (error) {
    if (/API \d{3}/.test((error as Error).message)) return json({ error: (error as Error).message.slice(0, 600) }, 502);
    throw error;
  }
  if (result.status === 'off') return json({ error: 'The digest needs AI_PROVIDER=anthropic or openai and AI_API_KEY under Settings > Apps > Twenty CLM > Setup.' }, 409);
  if (result.status === 'not-found') return json({ error: 'Document version not found' }, 404);
  if (result.status === 'no-clauses') return json({ error: 'Cut the version into clauses first (POST /s/clauses/index)' }, 409);
  return result;
};

export default defineLogicFunction({
  universalIdentifier: 'f9a0b1c2-d3e4-4f5a-8b6c-8d9e0f1a2b3c',
  name: 'contracts-digest',
  description: 'Write a cited digest of a document version and propose the contract fields it supports, cross-checked against the clause facts',
  timeoutSeconds: 180,
  handler,
  httpRouteTriggerSettings: { path: '/contracts/digest', httpMethod: 'POST', isAuthRequired: true },
});
