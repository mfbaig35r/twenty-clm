import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  decideProposal,
  loadProposalForDecision,
} from 'src/extraction/decide-proposal.util';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { routeBody } from 'src/utils/route-body.util';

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
  const proposal = await loadProposalForDecision(client, proposalId);
  if (!proposal) return bad('Proposal not found', 404);
  if (proposal.status !== 'PROPOSED')
    return bad(`Proposal already ${proposal.status?.toLowerCase()}`, 409);
  // Accepting writes the contract as the caller, which is its own authorization. Rejecting writes only the
  // proposal, an app-owned record, so the caller's right to the contract is checked the old way first.
  let result;
  try {
    if (decision === 'REJECT')
      await assertCallerCanUpdate(
        event,
        'contract',
        proposal.contractId,
        context,
      );
    result = await decideProposal(
      client,
      proposal,
      decision,
      await describeActor(event, context),
      callerClient(event, 'contract', context),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  if ('error' in result) return bad(result.error, result.status);
  return {
    proposalId: proposal.id,
    decision,
    field: proposal.contractField,
    applied: result.applied,
    event: result.event,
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
