import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import {
  asCaller,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = {
  obligationId?: string;
  decision?: 'ACCEPT' | 'DISMISS';
  dueDate?: string | null;
};
const bad = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** The click that makes a proposed obligation live, or sets it aside. Recorded either way. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { obligationId, decision, dueDate } = routeBody<Input>(event);
  if (!obligationId || (decision !== 'ACCEPT' && decision !== 'DISMISS'))
    return bad('obligationId and decision (ACCEPT or DISMISS) are required');
  const client = new CoreApiClient({ runAs: 'application' });
  const { obligation } = await client
    .query({
      obligation: {
        __args: { filter: { id: { eq: obligationId } } },
        id: true,
        name: true,
        proposed: true,
        contractId: true,
        documentClauseId: true,
      },
    })
    .catch((error) => notFoundAs(error, { obligation: null }));
  if (!obligation?.contractId) return bad('Obligation not found', 404);
  if (!obligation.proposed)
    return bad('This obligation is not a proposal', 409);
  let caller: CoreApiClient;
  try {
    caller = callerClient(event, 'obligation', context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const data =
    decision === 'ACCEPT'
      ? {
          proposed: false,
          status: 'OPEN' as const,
          ...(dueDate ? { dueDate } : {}),
        }
      : { proposed: false, status: 'CANCELLED' as const };
  try {
    await asCaller('obligation', () =>
      caller.mutation({
        updateObligation: { __args: { id: obligation.id, data }, id: true },
      }),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  await recordDocumentEvent({
    eventType: 'OBLIGATION_UPDATED',
    name: `${decision === 'ACCEPT' ? 'Accepted' : 'Dismissed'} proposed obligation · ${obligation.name ?? ''}`,
    ...(await describeActor(event, context)),
    contractId: obligation.contractId,
    detail: {
      obligationId: obligation.id,
      decision,
      documentClauseId: obligation.documentClauseId ?? null,
      dueDate: dueDate ?? null,
    },
  });
  return { obligationId: obligation.id, decision };
};

export default defineLogicFunction({
  universalIdentifier: '749ab2dc-85a2-46bf-a426-f2e0604101d3',
  name: 'obligation-decide',
  description: 'Accept a proposed obligation as live, or dismiss it',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/obligations/decide',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
