import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import { adminOnly } from 'src/utils/admin-only.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { jsonResponse } from 'src/utils/json-response.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { childContractId?: string; parentContractId?: string };

/**
 * POST /s/migration/groups/link: records that a contract amends or works under another, as a person confirmed.
 * Refuses a contract as its own parent and a loop (the parent already under the child). Administrators only.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  const refused = await adminOnly(event, context);
  if (refused) return refused;
  const { childContractId: child, parentContractId: parent } =
    routeBody<Input>(event);
  if (!child || !parent || child === parent)
    return jsonResponse(
      {
        error:
          'childContractId and parentContractId, two different contracts, are required',
      },
      400,
    );
  const client = new CoreApiClient({ runAs: 'application' });
  const { contracts } = await client.query({
    contracts: {
      __args: { filter: { id: { in: [child, parent] } }, first: 2 },
      edges: { node: { id: true, name: true, parentContractId: true } },
    },
  });
  const found = new Map(
    (contracts?.edges ?? []).map((e) => [e.node.id, e.node]),
  );
  if (!found.has(child) || !found.has(parent))
    return jsonResponse({ error: 'Contract not found' }, 404);
  if (found.get(parent)?.parentContractId === child)
    return jsonResponse(
      { error: 'The parent is already under this contract' },
      409,
    );

  await client.mutation({
    updateContract: {
      __args: { id: child, data: { parentContractId: parent } },
      id: true,
    },
  });
  const actor = await describeActor(event, context);
  await recordDocumentEvent(
    {
      eventType: 'CONTRACT_LINKED',
      name: `Linked under ${found.get(parent)?.name ?? 'its parent'}`,
      actor: actor.actor,
      contractId: child,
      documentVersionId: null,
      detail: {
        parentContractId: parent,
        parentName: found.get(parent)?.name ?? '',
      },
    },
    client,
  );
  return { childContractId: child, parentContractId: parent };
};

export default defineLogicFunction({
  universalIdentifier: '1f908fe2-a550-475c-aefb-bb60105a90f6',
  name: 'migration-groups-link',
  description:
    'Record that a contract amends or works under another, as a person confirmed; administrators only',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/migration/groups/link',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
