import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { ApprovalError, openApproval } from 'src/utils/open-approval.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  contractId?: string;
  records?: { id: string }[];
  approverId?: string;
  documentVersionId?: string;
  step?: number;
};
const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * APP-1: POST /s/approvals/request, the "Request approval" workflow action, and the shipped manual workflow.
 * Accepts a flat contractId or the bulk records[] shape from a selection. The work is in openApproval.
 */
const requestOne = async (
  event: RoutePayload,
  context: RunContext | undefined,
  contractId: string,
  input: Input,
) => {
  await assertCallerCanUpdate(event, 'contract', contractId, context);
  return openApproval(
    contractId,
    {
      approverId: input.approverId,
      documentVersionId: input.documentVersionId,
      step: input.step,
    },
    await describeActor(event, context),
  );
};

/**
 * APP-1: POST /s/approvals/request, the "Request approval" workflow action, and the shipped manual workflow.
 * Accepts a flat contractId, or the bulk records[] shape from a selection, in which case every selected contract
 * gets its own attempt and its own line in the answer; one refusal or failure never stops the others.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  if (!input.contractId && input.records?.length) {
    const results: {
      contractId: string;
      ok: boolean;
      result?: unknown;
      error?: string;
      status?: number;
    }[] = [];
    for (const { id } of input.records) {
      try {
        results.push({
          contractId: id,
          ok: true,
          result: await requestOne(event, context, id, input),
        });
      } catch (error) {
        if (error instanceof CallerForbiddenError)
          results.push({
            contractId: id,
            ok: false,
            status: 403,
            error: error.message,
          });
        else if (error instanceof ApprovalError)
          results.push({
            contractId: id,
            ok: false,
            status: error.status,
            error: error.message,
          });
        else throw error;
      }
    }
    return {
      requested: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }
  const contractId = input.contractId;
  if (!contractId) return bad('contractId is required');
  try {
    return await requestOne(event, context, contractId, input);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    if (error instanceof ApprovalError) return bad(error.message, error.status);
    throw error;
  }
};

export default defineLogicFunction({
  universalIdentifier: '1e0ed5d7-d755-42a1-87f9-805ce037d9de',
  name: 'approval-request',
  description:
    'Open an approval step on a contract, or on each selected contract, and set it to Pending approval',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/approvals/request',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Request approval',
    icon: 'IconCircleCheck',
    inputSchema: [
      { type: 'string', label: 'Contract id' },
      { type: 'string', label: 'Approver (workspace member id, optional)' },
    ],
  },
});
