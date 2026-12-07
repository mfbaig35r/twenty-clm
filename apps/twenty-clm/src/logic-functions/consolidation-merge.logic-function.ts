import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type RunContext } from 'src/types/run-context';
import {
  assertCallerCanUpdate,
  CallerForbiddenError,
  forbiddenResponse,
} from 'src/utils/assert-caller-can-update.util';
import { describeActor } from 'src/utils/describe-actor.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

/**
 * company: losers' contracts and people move to the winner company.
 * person: losers' contracts move to the winner person as counterparty contact.
 * company-is-person: the company's contracts get the person as contact and no company.
 * placeholder: the company's contracts lose their counterparty.
 * In every case the losers go to the trash under the caller's own permissions, never the app's.
 */
type Kind = 'company' | 'person' | 'company-is-person' | 'placeholder';
type Input = { kind?: Kind; winnerId?: string; loserIds?: string[] };
const KINDS: Kind[] = ['company', 'person', 'company-is-person', 'placeholder'];
const bad = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const handler = async (event: RoutePayload, context?: RunContext) => {
  const { kind, winnerId, loserIds } = routeBody<Input>(event);
  if (
    !kind ||
    !KINDS.includes(kind) ||
    !Array.isArray(loserIds) ||
    loserIds.length === 0 ||
    loserIds.length > 20
  )
    return bad('kind, loserIds (1 to 20) are required');
  if (kind !== 'placeholder' && !winnerId)
    return bad('winnerId is required for this kind');
  if (winnerId && loserIds.includes(winnerId))
    return bad('The winner cannot also be a loser');

  // The caller must be allowed to change what survives and what goes: Twenty's roles decide, not the app's.
  try {
    // winnerId is present for every kind but placeholder, checked above; the guard here is what the types see.
    if (kind === 'company' && winnerId)
      await assertCallerCanUpdate(event, 'company', winnerId, context);
    if ((kind === 'person' || kind === 'company-is-person') && winnerId)
      await assertCallerCanUpdate(event, 'person', winnerId, context);
    for (const id of loserIds)
      await assertCallerCanUpdate(
        event,
        kind === 'person' ? 'person' : 'company',
        id,
        context,
      );
  } catch (error) {
    if (error instanceof CallerForbiddenError) return forbiddenResponse(error);
    throw error;
  }

  const app = new CoreApiClient({ runAs: 'application' });
  const caller = new CoreApiClient();
  const contractFilter =
    kind === 'person'
      ? { counterpartyContactId: { in: loserIds } }
      : { counterpartyId: { in: loserIds } };
  const { contracts } = await app.query({
    contracts: {
      __args: { filter: contractFilter, first: 500 },
      edges: {
        node: {
          id: true,
          name: true,
          counterpartyId: true,
          counterpartyContactId: true,
        },
      },
    },
  });
  const affected = (contracts?.edges ?? []).map((e) => e.node);
  const data =
    kind === 'company'
      ? { counterpartyId: winnerId }
      : kind === 'person'
        ? { counterpartyContactId: winnerId }
        : kind === 'company-is-person'
          ? { counterpartyId: null, counterpartyContactId: winnerId }
          : { counterpartyId: null };
  if (affected.length > 0)
    await app.mutation({
      updateContracts: {
        __args: { filter: { id: { in: affected.map((c) => c.id) } }, data },
        id: true,
      },
    });

  // People attached to a losing company follow it; under the caller's rights, since the app never edits people.
  let peopleMoved: number | 'not permitted' = 0;
  if (kind === 'company') {
    try {
      const { people } = await app.query({
        people: {
          __args: { filter: { companyId: { in: loserIds } }, first: 200 },
          edges: { node: { id: true } },
        },
      });
      const ids = (people?.edges ?? []).map((e) => e.node.id);
      if (ids.length > 0)
        await caller.mutation({
          updatePeople: {
            __args: {
              filter: { id: { in: ids } },
              data: { companyId: winnerId },
            },
            id: true,
          },
        });
      peopleMoved = ids.length;
    } catch {
      peopleMoved = 'not permitted';
    }
  }

  let trashed = false;
  try {
    if (kind === 'person')
      await caller.mutation({
        deletePeople: {
          __args: { filter: { id: { in: loserIds } } },
          id: true,
        },
      });
    else
      await caller.mutation({
        deleteCompanies: {
          __args: { filter: { id: { in: loserIds } } },
          id: true,
        },
      });
    trashed = true;
  } catch {
    trashed = false;
  }

  const actor = await describeActor(event, context);
  const names = (ids: string[]) => ids.map((id) => id.slice(0, 8)).join(', ');
  for (const c of affected) {
    await recordDocumentEvent({
      eventType: 'COUNTERPARTY_MERGED',
      name:
        kind === 'placeholder'
          ? 'Counterparty removed: it was a placeholder'
          : `Counterparty consolidated (${kind})`,
      ...actor,
      contractId: c.id,
      detail: {
        kind,
        winnerId: winnerId ?? null,
        loserIds,
        before: {
          counterpartyId: c.counterpartyId,
          counterpartyContactId: c.counterpartyContactId,
        },
        after: data,
        trashed,
      },
    });
  }
  return {
    kind,
    winnerId: winnerId ?? null,
    loserIds,
    contractsRepointed: affected.length,
    peopleMoved,
    trashed,
    note: trashed
      ? null
      : `The losing record${loserIds.length === 1 ? ' was' : 's were'} not moved to the trash (${names(loserIds)}): your role cannot delete them. Contracts were repointed.`,
  };
};

export default defineLogicFunction({
  universalIdentifier: '7825b413-abc5-492d-bfb2-97b0031eba5a',
  name: 'consolidation-merge',
  description:
    "Merge duplicate counterparties a person confirmed: repoint their contracts and people, trash the losers under the caller's own permissions",
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: '/consolidation/merge',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
