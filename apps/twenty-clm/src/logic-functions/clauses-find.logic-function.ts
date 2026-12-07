import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { CLAUSE_TYPES, type ClauseType } from 'src/clauses/clause-types';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  query?: string;
  contractId?: string;
  clauseType?: string;
  limit?: number;
};

const words = (q?: string) =>
  (q ?? '')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1)
    .slice(0, 8);
const escapeLike = (w: string) => w.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * find_clauses: full-text search over clauses, optionally within one contract or one clause type.
 * Runs as the calling member within the app's role, so it sees what they may see. Every hit carries the
 * contract, the version, the clause path and the offsets, so the answer can cite it.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const limit = Math.min(Math.max(1, input.limit ?? 10), 50);
  const clauseType =
    input.clauseType &&
    (CLAUSE_TYPES as readonly string[]).includes(input.clauseType)
      ? (input.clauseType as ClauseType)
      : undefined;
  const client = new CoreApiClient();
  const { documentClauses } = await client.query({
    documentClauses: {
      __args: {
        // Every word must appear in the clause text. The workspace's ranked search also covers clauses (their text is a
        // searchable field); the filter API only exposes pattern matching, so this is a conjunction, not a ranking.
        filter: {
          and: [
            ...words(input.query).map((w) => ({
              text: { ilike: `%${escapeLike(w)}%` },
            })),
            ...(input.contractId
              ? [{ contractId: { eq: input.contractId } }]
              : []),
            ...(clauseType ? [{ clauseType: { eq: clauseType } }] : []),
          ],
        },
        orderBy: [{ contractId: 'AscNullsLast' }, { ordinal: 'AscNullsLast' }],
        first: limit,
      },
      edges: {
        node: {
          id: true,
          clausePath: true,
          heading: true,
          clauseType: true,
          text: true,
          charStart: true,
          charEnd: true,
          documentVersionId: true,
          contract: { id: true, name: true },
          documentVersion: { name: true, versionNumber: true },
        },
      },
    },
  });
  const hits = (documentClauses?.edges ?? []).map(({ node }) => ({
    clauseId: node.id,
    contractId: node.contract?.id ?? null,
    contract: node.contract?.name ?? null,
    version: node.documentVersion?.name ?? null,
    clausePath: node.clausePath,
    heading: node.heading,
    clauseType: node.clauseType,
    charStart: node.charStart,
    charEnd: node.charEnd,
    excerpt: (node.text ?? '').slice(0, 600),
  }));
  return { query: input.query ?? '', count: hits.length, hits };
};

export default defineLogicFunction({
  universalIdentifier: '21772c85-1ddc-4dc3-aa8e-8c4511d01ad0',
  name: 'clauses-find',
  description:
    'find_clauses: search the contract repository at clause level. Returns clauses with contract, version, path, type and an excerpt; use clauses-get for the full text. Filter by contractId or clauseType (DEFINITIONS, TERM, TERMINATION, PAYMENT, PRICING, CONFIDENTIALITY, INTELLECTUAL_PROPERTY, INDEMNITY, LIABILITY, WARRANTIES, GOVERNING_LAW, DISPUTES, NOTICES, ASSIGNMENT, FORCE_MAJEURE, INSURANCE, DATA_PROTECTION, NON_COMPETE, SIGNATURES, SCHEDULE, OTHER).',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/find',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Words to search for in clause text',
        },
        contractId: { type: 'string', description: 'Limit to one contract' },
        clauseType: { type: 'string', description: 'Limit to one clause type' },
        limit: { type: 'number', description: 'Max results, up to 50' },
      },
    },
  },
});
