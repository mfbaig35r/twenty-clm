import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import { assertCallerCanUpdate, CallerForbiddenError, forbiddenResponse } from 'src/utils/assert-caller-can-update.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

type Input = { obligationId?: string; status?: 'OPEN' | 'DONE' | 'CANCELLED'; note?: string };
const bad = (message: string, status = 400) => new Response(JSON.stringify({ error: message }), { status, headers: { 'content-type': 'application/json' } });

/** Mark an ordinary obligation (payment, deliverable, report) done or cancelled, or reopen it. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { obligationId, status, note } = routeBody<Input>(event);
  if (!obligationId || !status) return bad('obligationId and status are required');
  const client = new CoreApiClient({ runAs: 'application' });
  const outcome = status === 'DONE' ? 'COMPLETED' : status === 'CANCELLED' ? 'CANCELLED' : 'OPEN';
  const { obligation } = await client.query({ obligation: { __args: { filter: { id: { eq: obligationId } } }, id: true, name: true, contractId: true, description: true } }).catch(() => ({ obligation: null }));
  if (!obligation) return bad('Obligation not found', 404);
  try {
    await assertCallerCanUpdate(event, 'obligation', obligation.id);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  await client.mutation({
    updateObligation: {
      __args: { id: obligationId, data: { status, outcome, decidedAt: status === 'OPEN' ? null : new Date().toISOString(), ...(note ? { description: `${obligation.description ?? ''}\n${note}`.trim() } : {}) } },
      id: true,
    },
  });
  await recordDocumentEvent({
    eventType: 'OBLIGATION_UPDATED',
    name: `Obligation ${status.toLowerCase()} · ${obligation.name ?? 'obligation'}`,
    ...(await describeActor(event, context)),
    contractId: obligation.contractId ?? null,
    detail: { obligationId, status, outcome, note: note ?? '' },
  });
  return { obligationId, status, outcome };
};

export default defineLogicFunction({
  universalIdentifier: '199611e6-8d54-4a5a-8281-ca362c85a912',
  name: 'obligation-update',
  description: 'Mark an obligation done, cancelled or open again',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: { path: '/obligations/update', httpMethod: 'POST', isAuthRequired: true },
});
