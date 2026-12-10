import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';
import { matchRoutingRule } from 'src/utils/match-routing-rule.util';
import { type RunContext } from 'src/types/run-context';
import { describeActor } from 'src/utils/describe-actor.util';
import {
  asCaller,
  callerClient,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { routeBody } from 'src/utils/route-body.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type CreatedEvent = {
  recordId?: string;
  properties?: { after?: { id?: string } };
};
type RouteInput = { contractId?: string };

/**
 * INT-3 triage. Runs when a contract is created (and on demand at POST /s/intake/route).
 * If the request has no owner yet, the best active Routing Rule assigns one. Never overrides a chosen owner.
 */
const handler = async (event: unknown, context?: RunContext) => {
  const asEvent = event as CreatedEvent;
  const contractId =
    asEvent.recordId ??
    asEvent.properties?.after?.id ??
    routeBody<RouteInput>(event).contractId;
  if (!contractId)
    return jsonResponse({ error: 'contractId is required' }, 400);

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client
    .query({
      contract: {
        __args: { filter: { id: { eq: contractId } } },
        id: true,
        name: true,
        contractType: true,
        ownerId: true,
        value: { amountMicros: true },
      },
    })
    .catch((error) => notFoundAs(error, { contract: null }));
  if (!contract) return jsonResponse({ error: 'Contract not found' }, 404);
  let writer: CoreApiClient = client;
  if (!asEvent.recordId) {
    try {
      writer = callerClient(
        event as { userWorkspaceId?: string | null },
        'contract',
        context,
      );
    } catch (error) {
      if (error instanceof CallerForbiddenError)
        return forbiddenResponse(error);
      throw error;
    }
  }
  if (contract.ownerId)
    return {
      contractId,
      routed: false,
      reason: 'owner already set',
      ownerId: contract.ownerId,
    };

  const { routingRules } = await client.query({
    routingRules: {
      __args: { filter: { isActive: { eq: true } }, first: 200 },
      edges: {
        node: {
          id: true,
          contractType: true,
          minValue: true,
          priority: true,
          isActive: true,
          assigneeId: true,
        },
      },
    },
  });
  const valueMajor = contract.value?.amountMicros
    ? Number(contract.value.amountMicros) / 1_000_000
    : null;
  const rule = matchRoutingRule(
    (routingRules?.edges ?? []).map((e) => e.node as RoutingRuleCandidate),
    { contractType: contract.contractType ?? null, valueMajor },
  );
  if (!rule?.assigneeId)
    return { contractId, routed: false, reason: 'no matching routing rule' };

  try {
    await asCaller('contract', () =>
      writer.mutation({
        updateContract: {
          __args: { id: contractId, data: { ownerId: rule.assigneeId } },
          id: true,
        },
      }),
    );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  await recordDocumentEvent({
    eventType: 'INTAKE_ROUTED',
    name: `Routed to owner · ${contract.name ?? 'contract'}`,
    ...(await describeActor(event, context)),
    contractId,
    detail: { ruleId: rule.id, ownerId: rule.assigneeId },
  });

  return {
    contractId,
    routed: true,
    ruleId: rule.id,
    ownerId: rule.assigneeId,
  };
};

export default defineLogicFunction({
  universalIdentifier: 'a7e7f961-8380-4ffa-96ad-023d12c0989a',
  name: 'intake-route',
  description:
    'Assign an owner to a new contract request from the Routing Rules',
  timeoutSeconds: 30,
  handler,
  eventTriggerSettings: {
    on: 'recordEvent',
    objectUniversalIdentifier: CLM_OBJECT.contract,
    action: 'created',
  },
  httpRouteTriggerSettings: {
    path: '/intake/route',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
