import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { loadProposalForDecision } from 'src/extraction/decide-proposal.util';
import { FIELD_LABEL, isExtractableField } from 'src/extraction/types';
import { badRequest } from 'src/portfolio/list-envelope.util';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  RecordNotFoundError,
} from 'src/utils/assert-caller-can-update.util';
import {
  CONFIRMATION_TTL_SECONDS,
  principalOf,
  signConfirmation,
} from 'src/utils/confirmation-token.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { proposalId?: string; decision?: 'ACCEPT' | 'REJECT' };

/**
 * Preview of accepting or rejecting a proposal: what would change, on which record, from what evidence, whether
 * this caller may do it, and a confirmation token good for ten minutes that binds exactly this change to this
 * caller. Writes nothing. The answer's status is `confirmation_required`: it is an outcome for a person to act
 * on, not an error for a client to retry.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { proposalId, decision } = routeBody<Input>(event);
  if (!proposalId || (decision !== 'ACCEPT' && decision !== 'REJECT'))
    return badRequest(
      'proposalId and decision (ACCEPT or REJECT) are required',
    );
  const client = new CoreApiClient({ runAs: 'application' });
  const first = await loadProposalForDecision(client, proposalId);
  if (!first) return jsonResponse({ error: 'Proposal not found' }, 404);
  if (first.status !== 'PROPOSED')
    return jsonResponse(
      {
        error: `Proposal already ${first.status?.toLowerCase()}`,
        code: 'conflict',
        status: first.status,
      },
      409,
    );

  // The authority check is an empty update in the caller's context, which moves the contract's updatedAt. It
  // runs first, and the versions the token binds are read after it, so the commit sees what the token says.
  let authorized = true;
  let reason: string | null = null;
  try {
    await assertCallerCanUpdate(event, 'contract', first.contractId, context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) {
      authorized = false;
      reason = error.message;
    } else if (error instanceof RecordNotFoundError) {
      return jsonResponse({ error: 'Contract not found' }, 404);
    } else throw error;
  }
  const proposal = (await loadProposalForDecision(client, proposalId)) ?? first;

  const field = proposal.contractField ?? '';
  const preview = {
    proposalId: proposal.id,
    decision,
    contract: { id: proposal.contractId, name: proposal.contractName },
    field,
    fieldLabel: isExtractableField(field) ? FIELD_LABEL[field] : field,
    before: proposal.currentValue,
    after:
      decision === 'ACCEPT' ? proposal.proposedValue : proposal.currentValue,
    evidence: {
      quote: proposal.quote,
      clausePath: proposal.clausePath,
      verification: proposal.verification,
      modelSelfAssessment: proposal.confidence,
    },
    effects:
      decision === 'ACCEPT'
        ? [
            `Sets ${isExtractableField(field) ? FIELD_LABEL[field] : field} on the contract`,
            ...(field === 'counterpartyName'
              ? [
                  'Resolves the name to a Company by exact or normalised match; a person becomes the counterparty contact; an unknown company is not created and the commit is refused',
                ]
              : []),
            'Marks the proposal accepted and appends an audit event',
          ]
        : [
            'Marks the proposal rejected and appends an audit event; the contract is unchanged',
          ],
    reversibility:
      decision === 'ACCEPT'
        ? 'compensatable: edit the field or revert the auto-accept'
        : 'compensatable: the proposal can be re-proposed',
    authorized,
    whyUnauthorized: reason,
  };
  if (!authorized)
    return jsonResponse(
      {
        status: 'permission_denied',
        preview,
        confirmationToken: null,
        expiresAt: null,
      },
      403,
    );

  const confirmationToken = await signConfirmation({
    kind: 'proposal-decision',
    proposalId: proposal.id,
    decision,
    principal: principalOf(event, context),
    proposalUpdatedAt: proposal.updatedAt,
    contractUpdatedAt: proposal.contractUpdatedAt,
  });
  return {
    status: 'confirmation_required',
    preview,
    confirmationToken,
    expiresAt: new Date(
      Date.now() + CONFIRMATION_TTL_SECONDS * 1000,
    ).toISOString(),
    instructions:
      'Show the preview to the user. Only after they confirm, call the commit with this token. The token is single-use, bound to this caller and this exact change, and expires.',
  };
};

export default defineLogicFunction({
  universalIdentifier: '6ec1829b-ec80-48c6-afc6-ebfb8c666351',
  name: 'proposals-preview-decision',
  description:
    'Preview accepting or rejecting an extraction proposal: the change, the evidence, whether the caller may, and a ten-minute confirmation token. Writes nothing.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/proposals/preview-decision',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
