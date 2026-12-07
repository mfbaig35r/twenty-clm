import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { routeBody } from 'src/utils/route-body.util';
import { notFoundAs } from 'src/utils/not-found-as.util';

type Input = { clauseId?: string };

/** get_clause: one clause in full, with its entities and its neighbours' paths, for citation. */
const handler = async (event: unknown) => {
  const { clauseId } = routeBody<Input>(event);
  if (!clauseId)
    return new Response(JSON.stringify({ error: 'clauseId is required' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  const client = new CoreApiClient();
  const { documentClause: clause } = await client
    .query({
      documentClause: {
        __args: { filter: { id: { eq: clauseId } } },
        id: true,
        clausePath: true,
        heading: true,
        number: true,
        level: true,
        ordinal: true,
        clauseType: true,
        text: true,
        charStart: true,
        charEnd: true,
        sha256: true,
        documentVersionId: true,
        contractId: true,
        contract: { name: true },
        documentVersion: { name: true, versionNumber: true },
        documentEntities: {
          __args: { first: 100 },
          edges: {
            node: {
              entityType: true,
              value: true,
              normalizedValue: true,
              entityRole: true,
              charStart: true,
              charEnd: true,
              confidence: true,
            },
          },
        },
      },
    })
    .catch((error) => notFoundAs(error, { documentClause: null }));
  if (!clause)
    return new Response(JSON.stringify({ error: 'Clause not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });
  return {
    clauseId: clause.id,
    contractId: clause.contractId,
    contract: clause.contract?.name ?? null,
    version: clause.documentVersion?.name ?? null,
    documentVersionId: clause.documentVersionId,
    clausePath: clause.clausePath,
    number: clause.number,
    heading: clause.heading,
    level: clause.level,
    clauseType: clause.clauseType,
    charStart: clause.charStart,
    charEnd: clause.charEnd,
    sha256: clause.sha256,
    text: clause.text,
    entities: (clause.documentEntities?.edges ?? []).map((e) => e.node),
  };
};

export default defineLogicFunction({
  universalIdentifier: '259bc729-147b-42f3-baba-44fd9dd2fa6b',
  name: 'clauses-get',
  description:
    'get_clause: one contract clause in full, with the facts read from it (parties, dates, amounts, durations, defined terms, governing law), by the clauseId a clauses-find result gave.',
  timeoutSeconds: 15,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/get',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        clauseId: {
          type: 'string',
          description: 'Clause id from find_clauses',
        },
      },
      required: ['clauseId'],
    },
  },
});
