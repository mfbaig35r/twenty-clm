import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  RENEWAL_DECISIONS,
  applyRenewalDecision,
} from 'src/utils/apply-renewal-decision.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  asCaller,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = {
  contractId?: string;
  obligationId?: string;
  decision?: 'RENEW' | 'RENEGOTIATE' | 'TERMINATE';
  newEndDate?: string | null;
  note?: string;
};
const bad = (message: string, status = 400) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Journey 3: the owner decides what happens at a notice deadline. Records the outcome on the obligation,
 * closes every open renewal/expiry obligation on the contract, and moves the contract:
 * Renew → Renewed with a new end date (the next sweep will raise the next notice); Renegotiate → In negotiation; Terminate → Terminated.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const input = routeBody<Input>(event);
  if (
    !input.contractId ||
    !input.decision ||
    !(RENEWAL_DECISIONS as readonly string[]).includes(input.decision)
  ) {
    return bad(
      'contractId and decision (RENEW, RENEGOTIATE or TERMINATE) are required',
    );
  }

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: input.contractId } } },
        id: true,
        name: true,
        status: true,
        effectiveDate: true,
        endDate: true,
        noticePeriodDays: true,
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract) return bad('Contract not found', 404);
  let caller: CoreApiClient;
  try {
    caller = callerClient(event, 'contract', context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  const effect = applyRenewalDecision(
    input.decision,
    {
      endDate: contract.endDate ?? null,
      effectiveDate: contract.effectiveDate ?? null,
      noticePeriodDays: contract.noticePeriodDays ?? null,
    },
    input.newEndDate ?? null,
  );
  const now = new Date().toISOString();

  const { obligations } = await client.query({
    obligations: {
      __args: {
        filter: {
          contractId: { eq: contract.id },
          kind: { in: ['RENEWAL_NOTICE', 'EXPIRY'] },
          status: { in: ['OPEN', 'OVERDUE'] },
        },
        first: 50,
      },
      edges: { node: { id: true, description: true } },
    },
  });
  try {
    await asCaller('contract', () =>
      caller.mutation({
        updateContract: {
          __args: {
            id: contract.id,
            data: {
              status: effect.contractStatus,
              ...(effect.newEndDate
                ? {
                    effectiveDate:
                      contract.endDate ?? contract.effectiveDate ?? null,
                    endDate: effect.newEndDate,
                  }
                : {}),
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
  const toClose = (obligations?.edges ?? []).map((e) => e.node);
  for (const obligation of toClose) {
    const isDecided =
      obligation.id === input.obligationId || !input.obligationId;
    await asCaller('obligation', () =>
      caller.mutation({
        updateObligation: {
          __args: {
            id: obligation.id,
            data: {
              status: 'DONE',
              outcome: effect.obligationOutcome,
              decidedAt: now,
              ...(isDecided && input.note
                ? {
                    description:
                      `${obligation.description ?? ''}\nDecision: ${input.note}`.trim(),
                  }
                : {}),
            },
          },
          id: true,
        },
      }),
    );
  }

  await recordDocumentEvent({
    eventType: 'RENEWAL_DECIDED',
    name: `${input.decision === 'RENEW' ? 'Renewed' : input.decision === 'RENEGOTIATE' ? 'Renegotiation opened' : 'Terminated'} · ${contract.name ?? 'contract'}`,
    ...(await describeActor(event, context)),
    contractId: contract.id,
    detail: {
      decision: input.decision,
      previousEndDate: contract.endDate ?? null,
      newEndDate: effect.newEndDate,
      obligationsClosed: toClose.length,
      hasNote: Boolean(input.note),
    },
  });

  return {
    contractId: contract.id,
    decision: input.decision,
    contractStatus: effect.contractStatus,
    newEndDate: effect.newEndDate,
    obligationsClosed: toClose.length,
  };
};

export default defineLogicFunction({
  universalIdentifier: '997a5409-883d-4a30-ab10-618d410ce3db',
  name: 'renewal-decide',
  description:
    'Record a renew / renegotiate / terminate decision: closes the notice obligations and moves the contract',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/renewals/decide',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  workflowActionTriggerSettings: {
    label: 'Decide renewal',
    icon: 'IconRefresh',
    inputSchema: [
      { type: 'string', label: 'Contract id' },
      {
        type: 'string',
        label: 'Decision',
        enum: ['RENEW', 'RENEGOTIATE', 'TERMINATE'],
      },
      { type: 'string', label: 'New end date (YYYY-MM-DD, renew only)' },
    ],
  },
});
