import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { routeBody } from 'src/utils/route-body.util';

type Input = {
  entityType?: string;
  value?: string;
  contractId?: string;
  limit?: number;
};
const escapeLike = (w: string) => w.replace(/[\\%_]/g, (c) => `\\${c}`);
const TYPES = [
  'PARTY',
  'DEFINED_TERM',
  'DATE',
  'AMOUNT',
  'DURATION',
  'GOVERNING_LAW',
  'PLACE',
  'PERSON',
  'EMAIL',
  'ADDRESS',
] as const;

/** find_entities: the named things across the repository, by type and value, each pointing at its clause. */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const limit = Math.min(Math.max(1, input.limit ?? 20), 100);
  const entityType =
    input.entityType && (TYPES as readonly string[]).includes(input.entityType)
      ? (input.entityType as (typeof TYPES)[number])
      : undefined;
  const { documentEntities } = await new CoreApiClient().query({
    documentEntities: {
      __args: {
        filter: {
          ...(entityType ? { entityType: { eq: entityType } } : {}),
          ...(input.value?.trim()
            ? {
                or: [
                  { value: { ilike: `%${escapeLike(input.value.trim())}%` } },
                  {
                    normalizedValue: {
                      ilike: `%${escapeLike(input.value.trim())}%`,
                    },
                  },
                ],
              }
            : {}),
          ...(input.contractId ? { contractId: { eq: input.contractId } } : {}),
        },
        orderBy: [{ normalizedValue: 'AscNullsLast' }],
        first: limit,
      },
      edges: {
        node: {
          id: true,
          entityType: true,
          value: true,
          normalizedValue: true,
          entityRole: true,
          confidence: true,
          documentClauseId: true,
          contract: { id: true, name: true },
          documentClause: { clausePath: true, heading: true },
        },
      },
    },
  });
  return {
    count: documentEntities?.edges?.length ?? 0,
    hits: (documentEntities?.edges ?? []).map(({ node }) => ({
      entityId: node.id,
      entityType: node.entityType,
      value: node.value,
      normalizedValue: node.normalizedValue,
      role: node.entityRole,
      confidence: node.confidence,
      contractId: node.contract?.id ?? null,
      contract: node.contract?.name ?? null,
      clauseId: node.documentClauseId,
      clausePath: node.documentClause?.clausePath ?? null,
      clauseHeading: node.documentClause?.heading ?? null,
    })),
  };
};

export default defineLogicFunction({
  universalIdentifier: 'e18cff6a-c851-4465-a64c-6f027d0a8d35',
  name: 'entities-find',
  description:
    'find_entities: facts read from contract clauses, each anchored to its clause (PARTY, DEFINED_TERM, DATE, AMOUNT, DURATION, GOVERNING_LAW, PLACE, PERSON, EMAIL, ADDRESS). Each hit points at its contract and clause; use clauses-get to read the passage.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/entities/find',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        entityType: { type: 'string', description: 'One of the entity types' },
        value: {
          type: 'string',
          description: 'Words to match in the value, e.g. a company name',
        },
        contractId: { type: 'string', description: 'Limit to one contract' },
        limit: { type: 'number', description: 'Max results, up to 100' },
      },
    },
  },
});
