import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { assertCallerCanUpdate, CallerForbiddenError, forbiddenResponse } from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

type Input = { contractId?: string; records?: { id: string }[]; approverId?: string; documentVersionId?: string; step?: number };
const bad = (message: string, status = 400) => new Response(JSON.stringify({ error: message }), { status, headers: { 'content-type': 'application/json' } });

/**
 * APP-1: open an approval step on a contract and move it to Pending approval.
 * Reachable as POST /s/approvals/request, as the "Request approval" workflow action, and from the shipped manual workflow.
 * Accepts a flat contractId or the bulk records[] shape from a selection.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  const contractId = input.contractId ?? input.records?.[0]?.id;
  if (!contractId) return bad('contractId is required');

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client.query({
    contract: {
      __args: { filter: { id: { eq: contractId } } },
      id: true, name: true, status: true,
      documentVersions: { __args: { orderBy: [{ versionNumber: 'DescNullsLast' }], first: 1 }, edges: { node: { id: true } } },
      approvals: { __args: { first: 100 }, edges: { node: { step: true } } },
    },
  }).catch(() => ({ contract: null }));
  if (!contract) return bad('Contract not found', 404);
  try {
    await assertCallerCanUpdate(event, 'contract', contract.id);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  const documentVersionId = input.documentVersionId ?? contract.documentVersions?.edges?.[0]?.node?.id ?? null;
  const existingSteps = (contract.approvals?.edges ?? []).map((e) => e.node.step ?? 0);
  const step = input.step ?? (existingSteps.length ? Math.max(...existingSteps) + 1 : 1);

  const created = await client.mutation({
    createApproval: {
      __args: {
        data: {
          name: `Approval ${step} · ${contract.name ?? 'contract'}`,
          step,
          decision: 'PENDING',
          comment: '',
          contractId: contract.id,
          ...(documentVersionId ? { documentVersionId } : {}),
          ...(input.approverId ? { approverId: input.approverId } : {}),
        },
      },
      id: true, name: true, step: true,
    },
  });

  if (contract.status !== 'PENDING_APPROVAL') {
    await client.mutation({ updateContract: { __args: { id: contract.id, data: { status: 'PENDING_APPROVAL' } }, id: true } });
  }

  const approval = created.createApproval;
  if (!approval) return bad('Approval could not be created', 500);
  await recordDocumentEvent({
    eventType: 'APPROVAL_REQUESTED',
    name: `Approval ${step} requested · ${contract.name ?? 'contract'}`,
    ...(await describeActor(event, context)),
    contractId: contract.id,
    documentVersionId,
    detail: { approvalId: approval.id, step, approverId: input.approverId ?? null },
  });

  return { approvalId: approval.id, name: approval.name, step, contractId: contract.id, documentVersionId, contractStatus: 'PENDING_APPROVAL' };
};

export default defineLogicFunction({
  universalIdentifier: '1e0ed5d7-d755-42a1-87f9-805ce037d9de',
  name: 'approval-request',
  description: 'Open an approval step on a contract (latest version by default) and set the contract to Pending approval',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: { path: '/approvals/request', httpMethod: 'POST', isAuthRequired: true },
  workflowActionTriggerSettings: {
    label: 'Request approval',
    icon: 'IconCircleCheck',
    inputSchema: [
      { type: 'string', label: 'Contract id' },
      { type: 'string', label: 'Approver (workspace member id, optional)' },
    ],
  },
});
