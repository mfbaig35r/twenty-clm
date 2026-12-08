import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import {
  READ_ONLY,
  body,
  signCursor,
  upstreamCursor,
  type ToolSpec,
} from './types.ts';
import { CLAUSE_TYPES } from './vocabulary.ts';

const inputSchema = {
  query: z
    .string()
    .max(200)
    .optional()
    .describe(
      'Phrase to find in clause text, heading or subject, e.g. "change of control", "most favored nation"',
    ),
  match: z
    .enum(['phrase', 'all_words'])
    .default('phrase')
    .describe(
      'phrase: the words in order (default); all_words: each word anywhere in the clause text',
    ),
  subject: z
    .string()
    .max(100)
    .optional()
    .describe(
      'What the clause regulates, in a few words, as labelled per clause; the most precise filter for concepts that are not clause types',
    ),
  clause_types: z
    .array(z.enum(CLAUSE_TYPES))
    .optional()
    .describe(
      'Structural types only; change of control, exclusivity and the like are subjects, not types',
    ),
  contract_id: z.string().uuid().optional(),
  version_id: z
    .string()
    .uuid()
    .optional()
    .describe('One document version; overrides latest_only'),
  latest_only: z
    .boolean()
    .default(true)
    .describe(
      'true: the latest version of each contract (default); false: every stored version, amendments included',
    ),
  matter_id: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(50).default(20),
  cursor: z
    .string()
    .optional()
    .describe('next_cursor from the previous page of the same query'),
  excerpt_chars: z.number().int().min(120).max(1000).default(300),
};

export const searchClauses: ToolSpec<typeof inputSchema> = {
  name: 'search_clauses',
  title: 'Search clauses',
  description: [
    'Returns clause hits (clause id, contract, version and its intent, path, heading, type with whether rules or the model typed it, subject, where the match was found, an excerpt around the match, offsets) with an exact total, a cursor, and a coverage block that says how many versions the search covered and whether a claim of absence is supported.',
    'Use it to find clause language or concepts across contracts; do not use it for whole clause text (get_clause_evidence) or for contract metadata (search_contracts). Matching is by pattern, not meaning: reworded clauses are missed, and when coverage.claim_of_absence_supported is false an empty result means "not found where indexed", never "absent". Change of control, exclusivity, most-favoured-nation and similar concepts are subjects, not clause_types.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const after = upstreamCursor(ctx, 'search_clauses', args);
    const result = (await ctx.twenty.call(
      'clauses/find',
      body({
        query: args.query,
        match: args.match,
        subject: args.subject,
        clauseTypes: args.clause_types,
        contractId: args.contract_id,
        versionId: args.version_id,
        latestOnly: args.latest_only,
        matterId: args.matter_id,
        limit: args.limit,
        after,
        excerptChars: args.excerpt_chars,
      }),
    )) as {
      hits: unknown[];
      count: number;
      nextCursor?: string | null;
    } & Record<string, unknown>;
    const { hits, count: _count, nextCursor, ...rest } = result;
    return {
      items: toSnakeKeys(hits),
      ...toSnakeKeys(rest),
      next_cursor: signCursor(ctx, 'search_clauses', args, nextCursor),
    };
  },
};
