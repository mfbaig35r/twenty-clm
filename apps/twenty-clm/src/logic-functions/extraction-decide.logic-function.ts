import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { coerceProposedValue } from 'src/extraction/coerce-proposed-value.util';
import { isExtractableField } from 'src/extraction/types';
import { type RunContext } from 'src/types/run-context';
import { assertCallerCanUpdate, CallerForbiddenError, forbiddenResponse } from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { proposalId?: string; decision?: 'ACCEPT' | 'REJECT' };

const bad = (error: string, status = 400) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });

/** The click that moves a proposed value into the contract, or sets it aside. Both are recorded. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { proposalId, decision } = routeBody<Input>(event);
  if (!proposalId || (decision !== 'ACCEPT' && decision !== 'REJECT')) return bad('proposalId and decision (ACCEPT or REJECT) are required');

  const client = new CoreApiClient({ runAs: 'application' });
  const { extractionProposal: proposal } = await client
    .query({ extractionProposal: { __args: { filter: { id: { eq: proposalId } } }, id: true, name: true, contractField: true, proposedValue: true, currentValue: true, status: true, contractId: true, documentVersionId: true } })
    .catch(() => ({ extractionProposal: null }));
  if (!proposal?.contractId) return bad('Proposal not found', 404);
  if (proposal.status !== 'PROPOSED') return bad(`Proposal already ${proposal.status?.toLowerCase()}`, 409);
  try {
    await assertCallerCanUpdate(event, 'contract', proposal.contractId);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  let applied: Record<string, unknown> = {};
  if (decision === 'ACCEPT') {
    const field = proposal.contractField ?? '';
    const value = proposal.proposedValue ?? '';
    if (!isExtractableField(field)) return bad(`Unknown contract field ${field}`, 422);
    if (field === 'counterpartyName') {
      const { companies } = await client.query({ companies: { __args: { filter: { name: { ilike: value } }, first: 2 }, edges: { node: { id: true, name: true } } } });
      const match = companies?.edges?.[0]?.node;
      if (!match) return bad(`No company named "${value}" in the workspace. Create it, then accept again.`, 422);
      applied = { counterpartyId: match.id };
    } else {
      const coerced = coerceProposedValue(field, value);
      if ('error' in coerced) return bad(`Cannot apply ${field}: ${coerced.error}`, 422);
      applied = coerced.patch;
    }
    await client.mutation({ updateContract: { __args: { id: proposal.contractId, data: applied }, id: true } });
  }

  const now = new Date().toISOString();
  await client.mutation({ updateExtractionProposal: { __args: { id: proposal.id, data: { status: decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED', decidedAt: now } }, id: true } });
  await recordDocumentEvent({
    eventType: 'EXTRACTION_DECIDED',
    name: `${decision === 'ACCEPT' ? 'Accepted' : 'Rejected'} · ${proposal.name ?? 'proposal'}`,
    ...(await describeActor(event, context)),
    contractId: proposal.contractId,
    documentVersionId: proposal.documentVersionId ?? null,
    detail: { proposalId: proposal.id, decision, field: proposal.contractField, before: proposal.currentValue, after: decision === 'ACCEPT' ? proposal.proposedValue : proposal.currentValue },
  });
  return { proposalId: proposal.id, decision, field: proposal.contractField, applied };
};

export default defineLogicFunction({
  universalIdentifier: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5e',
  name: 'extraction-decide',
  description: 'Accept or reject an extraction proposal; accepting writes the contract field',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: { path: '/extractions/decide', httpMethod: 'POST', isAuthRequired: true },
});
