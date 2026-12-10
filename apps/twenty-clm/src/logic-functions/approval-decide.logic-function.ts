import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  asCaller,
  assertCallerIsWorkspaceAdmin,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { resolveContractApprovalStatus } from 'src/utils/resolve-contract-approval-status.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = {
  approvalId?: string;
  decision?: 'APPROVED' | 'REJECTED';
  comment?: string;
};
const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Record a decision on an approval step, then derive the contract's status from all of its steps:
 * any rejection → In negotiation; all approved → Approved; otherwise still Pending approval.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { approvalId, decision, comment } = routeBody<Input>(event);
  if (!approvalId || (decision !== 'APPROVED' && decision !== 'REJECTED'))
    return bad('approvalId and decision (APPROVED or REJECTED) are required');

  const client = new CoreApiClient({ runAs: 'application' });
  const { approval } = await client
    .query({
      approval: {
        __args: { filter: { id: { eq: approvalId } } },
        id: true,
        contractId: true,
        decision: true,
        step: true,
        approverId: true,
      },
    })
    .catch((error) => notFoundAs(error, { approval: null }));
  if (!approval?.contractId) return bad('Approval not found', 404);
  let caller: CoreApiClient;
  try {
    caller = callerClient(event, 'approval', context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  if (approval.decision !== 'PENDING')
    return bad(`Approval already ${approval.decision}`, 409);
  // The step belongs to its approver. Anyone else needs to be an administrator to decide it for them.
  if (
    approval.approverId &&
    approval.approverId !== (context?.workspaceMemberId ?? null)
  ) {
    try {
      await assertCallerIsWorkspaceAdmin(
        event as { userWorkspaceId?: string | null; requestContext?: unknown },
        context,
      );
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return bad(
          'Only the assigned approver, or an administrator, may decide this step',
          403,
        );
      throw error;
    }
  }

  // The decision is the caller's own write; the role (and any row rule) decides here, with nothing probed first.
  try {
    await asCaller('approval', () =>
      caller.mutation({
        updateApproval: {
          __args: {
            id: approvalId,
            data: {
              decision,
              comment: comment ?? '',
              decidedAt: new Date().toISOString(),
            },
          },
          id: true,
        },
      }),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  // The contract's status follows from all of its steps: a consequence the app records, not a right the approver needs.

  const { approvals } = await client.query({
    approvals: {
      __args: {
        filter: { contractId: { eq: approval.contractId } },
        orderBy: [{ step: 'AscNullsLast' }],
        first: 100,
      },
      edges: { node: { decision: true } },
    },
  });
  const contractStatus = resolveContractApprovalStatus(
    (approvals?.edges ?? []).map(
      (e) => e.node.decision as 'PENDING' | 'APPROVED' | 'REJECTED' | null,
    ),
  );
  await client.mutation({
    updateContract: {
      __args: { id: approval.contractId, data: { status: contractStatus } },
      id: true,
    },
  });
  await recordDocumentEvent({
    eventType: 'APPROVAL_DECIDED',
    name: `Approval ${decision.toLowerCase()} · step ${approval.step ?? '?'}`,
    ...(await describeActor(event, context)),
    contractId: approval.contractId,
    detail: {
      approvalId,
      decision,
      hasComment: Boolean(comment),
      contractStatus,
    },
  });

  return {
    approvalId,
    decision,
    contractId: approval.contractId,
    contractStatus,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'dcebefff-8982-41ed-af75-eda8f3349191',
  name: 'approval-decide',
  description:
    'Approve or reject an approval step and recompute the contract status from all steps',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/approvals/decide',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Decide approval',
    icon: 'IconGavel',
    inputSchema: [
      { type: 'string', label: 'Approval id' },
      { type: 'string', label: 'Decision', enum: ['APPROVED', 'REJECTED'] },
      { type: 'string', label: 'Comment', multiline: true },
    ],
  },
});
