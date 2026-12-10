import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  decideProposal,
  existingDecisionReceipt,
  loadProposalForDecision,
} from 'src/extraction/decide-proposal.util';
import { badRequest } from 'src/portfolio/list-envelope.util';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
  RecordNotFoundError,
} from 'src/utils/assert-caller-can-update.util';
import {
  principalOf,
  verifyConfirmation,
} from 'src/utils/confirmation-token.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { confirmationToken?: string };

/**
 * Executes exactly what a preview showed, and only that. The token must verify, be unexpired, belong to this
 * caller, and describe the records as they still are; otherwise the caller is told to preview again. A token
 * redeemed twice answers with the receipt already written. Authorization is checked again here, at execution.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { confirmationToken } = routeBody<Input>(event);
  if (!confirmationToken) return badRequest('confirmationToken is required');
  const verified = await verifyConfirmation(confirmationToken);
  if (!verified.ok)
    return jsonResponse(
      {
        error:
          verified.why === 'expired'
            ? 'The confirmation has expired; preview the decision again'
            : 'The confirmation token is not valid',
        code: verified.why,
      },
      verified.why === 'expired' ? 410 : 400,
    );
  const { claims } = verified;
  if (claims.principal !== principalOf(event, context))
    return jsonResponse(
      {
        error: 'This confirmation was issued to a different caller',
        code: 'permission_denied',
      },
      403,
    );

  const client = new CoreApiClient({ runAs: 'application' });
  const proposal = await loadProposalForDecision(client, claims.proposalId);
  if (!proposal) return jsonResponse({ error: 'Proposal not found' }, 404);
  if (proposal.status !== 'PROPOSED') {
    const receipt = await existingDecisionReceipt(client, proposal);
    if (receipt && receipt.decision === claims.decision)
      return { outcome: 'already_executed', idempotent: true, receipt };
    return jsonResponse(
      {
        error: `Proposal already ${proposal.status?.toLowerCase()}`,
        code: 'conflict',
        status: proposal.status,
      },
      409,
    );
  }
  if (
    proposal.updatedAt !== claims.proposalUpdatedAt ||
    proposal.contractUpdatedAt !== claims.contractUpdatedAt
  )
    return jsonResponse(
      {
        error: 'The proposal or the contract changed since the preview',
        code: 'stale_state',
        current: {
          proposalUpdatedAt: proposal.updatedAt,
          contractUpdatedAt: proposal.contractUpdatedAt,
        },
        nextStep:
          'Preview the decision again and show the user the new preview',
      },
      409,
    );

  // Accepting writes the contract as the caller: Twenty's role (and any row rule) decides at the write itself.
  // Rejecting writes only the proposal, an app-owned record, so the caller's right is checked the old way first.
  let result;
  try {
    if (claims.decision === 'REJECT')
      await assertCallerCanUpdate(
        event,
        'contract',
        proposal.contractId,
        context,
      );
    result = await decideProposal(
      client,
      proposal,
      claims.decision,
      await describeActor(event, context),
      callerClient(event, 'contract', context),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    if (error instanceof RecordNotFoundError)
      return jsonResponse({ error: 'Contract not found' }, 404);
    throw error;
  }
  if ('error' in result)
    return jsonResponse({ error: result.error, code: 'failed' }, result.status);
  return { outcome: 'executed', idempotent: false, receipt: result };
};

export default defineLogicFunction({
  universalIdentifier: '5d6d4979-ceda-4d93-aab4-68048ffe44dc',
  name: 'proposals-commit-decision',
  description:
    'Execute a previewed proposal decision from its confirmation token: verifies the token, the caller, the record versions and the authorization again, writes once, and returns the audit receipt. A replay returns the receipt already written.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/proposals/commit-decision',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
