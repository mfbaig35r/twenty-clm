import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import { READ_ONLY, body, type ToolSpec } from './types.ts';

const inputSchema = {
  clause_ids: z
    .array(z.string().uuid())
    .min(1)
    .max(10)
    .describe('Clause ids from search_clauses; up to 10 per call'),
  include_facts: z
    .boolean()
    .default(true)
    .describe(
      'The facts read from each clause (parties, dates, amounts, durations, defined terms, governing law) with their origin, rules or model, and offsets',
    ),
  include_neighbours: z
    .boolean()
    .default(false)
    .describe(
      'The heading and opening of the previous and next clause, for context',
    ),
};

export const getClauseEvidence: ToolSpec<typeof inputSchema> = {
  name: 'get_clause_evidence',
  title: 'Get clause evidence',
  description: [
    'Returns the full text of up to ten clauses with everything a citation needs: exact offsets, the clause hash, the document version with its hash, intent and index state, the contract, the clause type and subject with their origins, the model’s one-line summary kept apart from the text, and the facts anchored to the clause; ids that did not resolve for this caller are listed under not_found.',
    'Use it to quote or verify clause language found with search_clauses; this is the only tool that returns whole clause text and the largest response on this surface, so request only the clauses you will cite. Do not use it to search.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const result = await ctx.twenty.call(
      'clauses/get',
      body({
        clauseIds: args.clause_ids,
        includeFacts: args.include_facts,
        includeNeighbours: args.include_neighbours,
      }),
    );
    return toSnakeKeys(result as Record<string, unknown>);
  },
};
