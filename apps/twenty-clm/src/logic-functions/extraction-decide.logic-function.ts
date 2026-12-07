import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { applyProposal } from 'src/extraction/apply-proposal.util';
import { isExtractableField } from 'src/extraction/types';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { proposalId?: string; decision?: 'ACCEPT' | 'REJECT' };

const bad = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** The click that moves a proposed value into the contract, or sets it aside. Both are recorded. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { proposalId, decision } = routeBody<Input>(event);
  if (!proposalId || (decision !== 'ACCEPT' && decision !== 'REJECT'))
    return bad('proposalId and decision (ACCEPT or REJECT) are required');

  const client = new CoreApiClient({ runAs: 'application' });
  const { extractionProposal: proposal } = await client
    .query({
      extractionProposal: {
        __args: { filter: { id: { eq: proposalId } } },
        id: true,
        name: true,
        contractField: true,
        proposedValue: true,
        currentValue: true,
        status: true,
        contractId: true,
        documentVersionId: true,
      },
    })
    .catch((error) => notFoundAs(error, { extractionProposal: null }));
  if (!proposal?.contractId) return bad('Proposal not found', 404);
  if (proposal.status !== 'PROPOSED')
    return bad(`Proposal already ${proposal.status?.toLowerCase()}`, 409);
  try {
    await assertCallerCanUpdate(
      event,
      'contract',
      proposal.contractId,
      context,
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  let applied: Record<string, unknown> = {};
  if (decision === 'ACCEPT') {
    const field = proposal.contractField ?? '';
    const value = proposal.proposedValue ?? '';
    if (!isExtractableField(field))
      return bad(`Unknown contract field ${field}`, 422);
    const result = await applyProposal(
      client,
      proposal.contractId,
      field,
      value,
    );
    if ('error' in result) return bad(result.error, result.status);
    applied = result.applied;
  }

  const now = new Date().toISOString();
  await client.mutation({
    updateExtractionProposal: {
      __args: {
        id: proposal.id,
        data: {
          status: decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
          decidedAt: now,
        },
      },
      id: true,
    },
  });
  await recordDocumentEvent({
    eventType: 'EXTRACTION_DECIDED',
    name: `${decision === 'ACCEPT' ? 'Accepted' : 'Rejected'} · ${proposal.name ?? 'proposal'}`,
    ...(await describeActor(event, context)),
    contractId: proposal.contractId,
    documentVersionId: proposal.documentVersionId ?? null,
    detail: {
      proposalId: proposal.id,
      decision,
      field: proposal.contractField,
      before: proposal.currentValue,
      after:
        decision === 'ACCEPT' ? proposal.proposedValue : proposal.currentValue,
    },
  });
  return {
    proposalId: proposal.id,
    decision,
    field: proposal.contractField,
    applied,
  };
};

export default defineLogicFunction({
  universalIdentifier: '9ef5fb28-f9fd-45fb-be7a-68c2f0238877',
  name: 'extraction-decide',
  description:
    'Accept or reject an extraction proposal; accepting writes the contract field',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/extractions/decide',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
