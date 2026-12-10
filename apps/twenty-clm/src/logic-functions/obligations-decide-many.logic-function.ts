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

type Input = {
  contractId?: string;
  obligationIds?: string[];
  decision?: 'ACCEPT' | 'DISMISS';
};
const bad = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** Accept or dismiss several proposed obligations of one contract at once, for example every proposed payment. One audit event names them all. */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const { contractId, obligationIds, decision } = routeBody<Input>(event);
  if (
    !contractId ||
    !Array.isArray(obligationIds) ||
    obligationIds.length === 0 ||
    (decision !== 'ACCEPT' && decision !== 'DISMISS')
  )
    return bad(
      'contractId, obligationIds and decision (ACCEPT or DISMISS) are required',
    );
  let caller: CoreApiClient;
  try {
    caller = callerClient(event, 'obligation', context);
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const client = new CoreApiClient({ runAs: 'application' });
  const { obligations } = await client.query({
    obligations: {
      __args: {
        filter: {
          id: { in: obligationIds.slice(0, 200) },
          contractId: { eq: contractId },
          proposed: { eq: true },
        },
        first: 200,
      },
      edges: { node: { id: true, name: true } },
    },
  });
  const rows = (obligations?.edges ?? []).map((e) => e.node);
  if (rows.length === 0)
    return bad('No proposed obligations among those ids on this contract', 404);
  const data =
    decision === 'ACCEPT'
      ? { proposed: false, status: 'OPEN' as const }
      : { proposed: false, status: 'CANCELLED' as const };
  // One bulk write in the caller's context; a row rule that hides some of them leaves them out, and the answer says so.
  let updated: { id: string }[];
  try {
    updated =
      (
        await asCaller('obligation', () =>
          caller.mutation({
            updateObligations: {
              __args: { filter: { id: { in: rows.map((r) => r.id) } }, data },
              id: true,
            },
          }),
        )
      ).updateObligations ?? [];
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }
  const done = new Set(updated.map((u) => u.id));
  const decided = rows.filter((r) => done.has(r.id));
  await recordDocumentEvent({
    eventType: 'OBLIGATION_UPDATED',
    name: `${decision === 'ACCEPT' ? 'Accepted' : 'Dismissed'} ${decided.length} proposed obligation${decided.length === 1 ? '' : 's'}`,
    ...(await describeActor(event, context)),
    contractId,
    detail: {
      decision,
      obligationIds: decided.map((r) => r.id),
      names: decided.map((r) => r.name).slice(0, 50),
    },
  });
  return {
    contractId,
    decision,
    count: decided.length,
    notPermitted: rows.length - decided.length,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'e66c838b-3b5b-44fe-a704-fcf60b2c8cdb',
  name: 'obligations-decide-many',
  description:
    'Accept or dismiss several proposed obligations of a contract in one step',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/obligations/decide-many',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
