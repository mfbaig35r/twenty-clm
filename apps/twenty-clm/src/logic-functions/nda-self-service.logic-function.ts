import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { DraftError, generateDraft } from 'src/utils/generate-draft.util';
import { ndaSelfServiceEligibility } from 'src/utils/nda-self-service-eligibility.util';
import { ApprovalError, openApproval } from 'src/utils/open-approval.util';
import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { contractId?: string };
const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Self-service NDAs: a new NDA request under the cap gets its draft generated from the house template and an
 * approval step opened, with no attorney in the loop until the decision. Runs from the shipped workflow on
 * every new contract (and on demand at POST /s/nda/self-service); anything that is not eligible is left alone.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { contractId } = routeBody<Input>(event);
  if (!contractId) return bad('contractId is required');
  const fromWorkflow = !event.requestContext;
  if (!fromWorkflow) {
    try {
      await assertCallerCanUpdate(event, 'contract', contractId, context);
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return forbiddenResponse(error);
      throw error;
    }
  }

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        id: true,
        name: true,
        contractType: true,
        status: true,
        ownerId: true,
        value: { amountMicros: true },
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract) return bad('Contract not found', 404);
  const { templates } = await client.query({
    templates: {
      __args: {
        filter: { isActive: { eq: true }, contractType: { eq: 'NDA' } },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });

  const maxValueMajor =
    Number(process.env.NDA_SELF_SERVICE_MAX_VALUE ?? 25_000) || 25_000;
  const eligibility = ndaSelfServiceEligibility({
    contractType: contract.contractType ?? null,
    status: contract.status ?? null,
    valueMajor: contract.value?.amountMicros
      ? Number(contract.value.amountMicros) / 1_000_000
      : null,
    hasActiveTemplate: (templates?.edges ?? []).length > 0,
    maxValueMajor,
  });
  if (!eligibility.eligible)
    return { contractId, eligible: false, reason: eligibility.reason };

  const actor = fromWorkflow
    ? { actor: 'NDA self-service', actorMemberId: null }
    : await describeActor(event, context);
  try {
    const draft = await generateDraft(contract.id, undefined, actor);
    const approval = await openApproval(
      contract.id,
      {
        approverId: contract.ownerId ?? null,
        documentVersionId: draft.documentVersionId,
      },
      actor,
    );
    return {
      contractId,
      eligible: true,
      draft: draft.name,
      approvalId: approval.approvalId,
      contractStatus: approval.contractStatus,
    };
  } catch (error) {
    if (error instanceof DraftError || error instanceof ApprovalError)
      return bad(error.message, error.status);
    throw error;
  }
};

export default defineLogicFunction({
  universalIdentifier: '04a80541-4fe2-4882-9bf3-de5fee24f6ad',
  name: 'nda-self-service',
  description:
    'Take a new NDA request under the cap from request to generated draft to approval, without an attorney',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/nda/self-service',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'NDA self-service',
    icon: 'IconBolt',
    inputSchema: [{ type: 'string', label: 'Contract id' }],
  },
});
