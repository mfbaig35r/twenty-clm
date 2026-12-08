import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { badRequest } from 'src/portfolio/list-envelope.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  clauseId?: string;
  /** Up to MAX_IDS clauses in one call; the answer lists the ids that did not resolve for this caller. */
  clauseIds?: string[];
  /** Default true: the facts anchored to each clause (parties, dates, amounts, defined terms, governing law). */
  includeFacts?: boolean;
  /** Default false: the heading and opening of the previous and next clause, for context. */
  includeNeighbours?: boolean;
};

const MAX_IDS = 10;
const NEIGHBOUR_CHARS = 200;

/**
 * get_clause: clauses in full with everything a citation needs: exact text and offsets, the clause hash, the
 * version's hash and index state, the contract, and the facts read from the clause with their origin. The only
 * route that returns whole clause text.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const ids = [
    ...new Set([
      ...(input.clauseIds ?? []),
      ...(input.clauseId ? [input.clauseId] : []),
    ]),
  ];
  if (ids.length === 0) return badRequest('clauseId or clauseIds is required');
  if (ids.length > MAX_IDS)
    return badRequest(`At most ${MAX_IDS} clauses per call`, {
      requested: ids.length,
    });
  const includeFacts = input.includeFacts !== false;

  const client = new CoreApiClient();
  const { documentClauses } = await client.query({
    documentClauses: {
      __args: { filter: { id: { in: ids } }, first: MAX_IDS },
      edges: {
        node: {
          id: true,
          clausePath: true,
          heading: true,
          number: true,
          level: true,
          ordinal: true,
          clauseType: true,
          typeSource: true,
          subject: true,
          subjectSource: true,
          summary: true,
          text: true,
          charStart: true,
          charEnd: true,
          sha256: true,
          documentVersionId: true,
          contractId: true,
          contract: { name: true },
          documentVersion: {
            name: true,
            versionNumber: true,
            sha256: true,
            documentIntent: true,
            clauseCount: true,
            clauseCoverage: true,
          },
          ...(includeFacts
            ? {
                documentEntities: {
                  __args: { first: 100 },
                  edges: {
                    node: {
                      id: true,
                      entityType: true,
                      value: true,
                      normalizedValue: true,
                      entityRole: true,
                      charStart: true,
                      charEnd: true,
                      confidence: true,
                      source: true,
                    },
                  },
                },
              }
            : {}),
        },
      },
    },
  });
  const rows = (documentClauses?.edges ?? []).map((e) => e.node);
  const found = new Set(rows.map((r) => r.id));
  const notFound = ids.filter((id) => !found.has(id));
  if (rows.length === 0)
    return new Response(
      JSON.stringify({ error: 'Clause not found', notFound }),
      {
        status: 404,
        headers: { 'content-type': 'application/json' },
      },
    );

  const neighbours = new Map<string, { previous: unknown; next: unknown }>();
  if (input.includeNeighbours) {
    await Promise.all(
      rows.map(async (row) => {
        const ordinal = row.ordinal ?? 0;
        const { documentClauses: around } = await client.query({
          documentClauses: {
            __args: {
              filter: {
                and: [
                  { documentVersionId: { eq: row.documentVersionId ?? '' } },
                  { ordinal: { in: [ordinal - 1, ordinal + 1] } },
                ],
              },
              first: 2,
            },
            edges: {
              node: {
                id: true,
                ordinal: true,
                clausePath: true,
                heading: true,
                text: true,
              },
            },
          },
        });
        const pick = (o: number) => {
          const n = (around?.edges ?? [])
            .map((e) => e.node)
            .find((c) => c.ordinal === o);
          return n
            ? {
                clauseId: n.id,
                clausePath: n.clausePath,
                heading: n.heading,
                opening: (n.text ?? '').slice(0, NEIGHBOUR_CHARS),
              }
            : null;
        };
        neighbours.set(row.id, {
          previous: pick(ordinal - 1),
          next: pick(ordinal + 1),
        });
      }),
    );
  }

  const shape = (clause: (typeof rows)[number]) => ({
    clauseId: clause.id,
    contractId: clause.contractId,
    contract: clause.contract?.name ?? null,
    version: clause.documentVersion?.name ?? null,
    documentVersionId: clause.documentVersionId,
    versionNumber: clause.documentVersion?.versionNumber ?? null,
    versionSha256: clause.documentVersion?.sha256 ?? null,
    documentIntent: clause.documentVersion?.documentIntent ?? null,
    versionIndexed: (clause.documentVersion?.clauseCount ?? 0) > 0,
    clauseCoverage: clause.documentVersion?.clauseCoverage ?? null,
    clausePath: clause.clausePath,
    number: clause.number,
    heading: clause.heading,
    level: clause.level,
    clauseType: clause.clauseType,
    typeSource: clause.typeSource ?? null,
    subject: clause.subject || null,
    subjectSource: clause.subjectSource ?? null,
    /** The model's one-line reading of the clause; not the clause. */
    summary: clause.summary || null,
    charStart: clause.charStart,
    charEnd: clause.charEnd,
    sha256: clause.sha256,
    text: clause.text,
    ...(includeFacts
      ? {
          facts: (
            (
              clause as {
                documentEntities?: {
                  edges?: { node: Record<string, unknown> }[];
                };
              }
            ).documentEntities?.edges ?? []
          ).map((e) => e.node),
        }
      : {}),
    ...(input.includeNeighbours
      ? { neighbours: neighbours.get(clause.id) ?? null }
      : {}),
  });

  // One id keeps the single-object answer the workspace assistant's tool has always had.
  if (ids.length === 1 && !input.clauseIds)
    return {
      ...shape(rows[0]),
      entities: (shape(rows[0]) as { facts?: unknown }).facts ?? [],
    };
  return { clauses: rows.map(shape), returned: rows.length, notFound };
};

export default defineLogicFunction({
  universalIdentifier: '259bc729-147b-42f3-baba-44fd9dd2fa6b',
  name: 'clauses-get',
  description:
    'get_clause: one or more contract clauses in full (up to 10), each with its exact text and offsets, hashes of the clause and of the stored document, the version and its index state, the contract, and the facts read from the clause with their origin (rules or model). The only route that returns whole clause text; cite from it.',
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
        clauseIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Up to 10 clause ids from find_clauses',
        },
        includeFacts: { type: 'boolean', description: 'Default true' },
        includeNeighbours: {
          type: 'boolean',
          description:
            'Default false: the previous and next clause heading and opening',
        },
      },
    },
  },
});
