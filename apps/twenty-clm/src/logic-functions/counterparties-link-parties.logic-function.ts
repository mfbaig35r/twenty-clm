import { defineLogicFunction } from 'twenty-sdk/define';
import { type RoutePayload } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  type LinkDecision,
  planPartyLinks,
  splitPersonName,
} from 'src/consolidation/link-parties.util';
import { type RunContext } from 'src/types/run-context';
import {
  assertCallerIsWorkspaceAdmin,
  authorizationResponse,
} from 'src/utils/assert-caller-can-update.util';
import { errorMessage } from 'src/utils/error-message.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = { contractId?: string; dryRun?: boolean };

/**
 * POST /s/counterparties/link-parties: for contracts that record no counterparty, read who the documents name on
 * the other side and link them: one natural person becomes the counterparty contact (a Person, found by surname
 * and initial or created), one company the counterparty (a Company, found by name key or created). Our own
 * entities, role words and blanks are not parties; several candidates are reported, never chosen. Administrators
 * only; dry run by default.
 */
const handler = async (event: RoutePayload, context?: RunContext) => {
  try {
    await assertCallerIsWorkspaceAdmin(
      event as { userWorkspaceId?: string | null; requestContext?: unknown },
      context,
    );
  } catch (error) {
    const response = authorizationResponse(error);
    if (response) return response;
    throw error;
  }
  const input = routeBody<Input>(event);
  const dryRun = input.dryRun !== false;
  const client = new CoreApiClient({ runAs: 'application' });

  const contracts = (
    await pageAll((after) =>
      client
        .query({
          contracts: {
            __args: {
              filter: {
                counterpartyId: { is: 'NULL' },
                counterpartyContactId: { is: 'NULL' },
                ...(input.contractId ? { id: { eq: input.contractId } } : {}),
              },
              first: PAGE,
              after,
            },
            edges: { node: { id: true, name: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.contracts),
    )
  ).map((e) => e.node);
  const ids = contracts.map((c) => c.id);
  const partiesByContract = new Map<
    string,
    { value: string; role: string }[]
  >();
  for (let i = 0; i < ids.length; i += PAGE) {
    const chunk = ids.slice(i, i + PAGE);
    const facts = await pageAll((after) =>
      client
        .query({
          documentEntities: {
            __args: {
              filter: {
                entityType: { eq: 'PARTY' },
                contractId: { in: chunk },
              },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                contractId: true,
                value: true,
                normalizedValue: true,
                entityRole: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEntities),
    );
    for (const { node } of facts) {
      if (!node.contractId) continue;
      partiesByContract.set(node.contractId, [
        ...(partiesByContract.get(node.contractId) ?? []),
        {
          value: node.normalizedValue || node.value || '',
          role: node.entityRole ?? '',
        },
      ]);
    }
  }
  const [people, companies] = await Promise.all([
    pageAll((after) =>
      client
        .query({
          people: {
            __args: { first: PAGE, after },
            edges: {
              node: { id: true, name: { firstName: true, lastName: true } },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.people),
    ).then((edges) =>
      edges.map((e) => ({
        id: e.node.id,
        firstName: e.node.name?.firstName ?? '',
        lastName: e.node.name?.lastName ?? '',
      })),
    ),
    pageAll((after) =>
      client
        .query({
          companies: {
            __args: { first: PAGE, after },
            edges: { node: { id: true, name: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.companies),
    ).then((edges) =>
      edges.map((e) => ({ id: e.node.id, name: e.node.name ?? '' })),
    ),
  ]);
  const ourEntities = (process.env.OUR_ENTITIES ?? '')
    .split('|')
    .map((e) => e.trim())
    .filter(Boolean);
  const decisions = planPartyLinks(
    contracts.map((c) => ({
      id: c.id,
      name: c.name ?? '',
      parties: partiesByContract.get(c.id) ?? [],
    })),
    ourEntities,
    people,
    companies,
  );
  const tally: Record<LinkDecision['action'], number> = {
    link_person: 0,
    link_company: 0,
    none: 0,
    ambiguous: 0,
  };
  for (const d of decisions) tally[d.action] += 1;
  if (dryRun) return { dryRun, contracts: contracts.length, tally, decisions };

  // Apply: one new record per distinct party, so two contracts naming the same new person share one Person.
  const created = new Map<string, string>();
  const applied: string[] = [];
  const failures: string[] = [];
  for (const d of decisions) {
    if (d.action !== 'link_person' && d.action !== 'link_company') continue;
    try {
      let targetId =
        d.existingId ?? created.get(`${d.action}:${d.party}`) ?? null;
      let madeNew = false;
      if (!targetId) {
        if (d.action === 'link_person') {
          const { firstName, lastName } = splitPersonName(d.party ?? '');
          const made = await client.mutation({
            createPerson: {
              __args: { data: { name: { firstName, lastName } } },
              id: true,
            },
          });
          targetId = made.createPerson?.id ?? null;
        } else {
          const made = await client.mutation({
            createCompany: {
              __args: { data: { name: d.party ?? '' } },
              id: true,
            },
          });
          targetId = made.createCompany?.id ?? null;
        }
        if (!targetId) throw new Error('record not created');
        created.set(`${d.action}:${d.party}`, targetId);
        madeNew = true;
      }
      await client.mutation({
        updateContract: {
          __args: {
            id: d.contractId,
            data:
              d.action === 'link_person'
                ? { counterpartyContactId: targetId }
                : { counterpartyId: targetId },
          },
          id: true,
        },
      });
      await recordDocumentEvent({
        eventType: 'COUNTERPARTY_LINKED',
        name: `Counterparty linked · ${d.party}`,
        actor: 'Twenty CLM (link parties)',
        contractId: d.contractId,
        documentVersionId: null,
        detail: {
          action: d.action,
          party: d.party,
          targetId,
          madeNew,
          reason: d.reason,
        },
      });
      applied.push(`${d.contract}: ${d.party}${madeNew ? ' (new)' : ''}`);
    } catch (error) {
      failures.push(`${d.contract}: ${errorMessage(error).slice(0, 120)}`);
    }
  }
  return {
    dryRun,
    contracts: contracts.length,
    tally,
    applied,
    failures,
    decisions,
  };
};

export default defineLogicFunction({
  universalIdentifier: '1788a256-d075-4cf5-8123-c969065650b0',
  name: 'counterparties-link-parties',
  description:
    'Link contracts that record no counterparty to the person or company their documents name; dry run by default',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/counterparties/link-parties',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
