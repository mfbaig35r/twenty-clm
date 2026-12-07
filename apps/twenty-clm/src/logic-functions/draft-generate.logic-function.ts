import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { DraftError, generateDraft } from 'src/utils/generate-draft.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { contractId?: string; templateId?: string };
const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** DRF-1: POST /s/drafts/generate and the "Generate draft" workflow action. The work is in generateDraft. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  if (!input.contractId) return bad('contractId is required');
  try {
    await assertCallerCanUpdate(event, 'contract', input.contractId, context);
    return await generateDraft(
      input.contractId,
      input.templateId,
      await describeActor(event, context),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    if (error instanceof DraftError) return bad(error.message, error.status);
    throw error;
  }
};

export default defineLogicFunction({
  universalIdentifier: '78fbe0ce-e8c4-456a-a986-2f78ab8a5459',
  name: 'draft-generate',
  description:
    'Generate a first draft .docx from a Template filled with the Contract fields, stored as the next version',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/drafts/generate',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Generate draft from template',
    icon: 'IconTemplate',
    inputSchema: [
      { type: 'string', label: 'Contract id' },
      { type: 'string', label: 'Template id (optional)' },
    ],
  },
});
