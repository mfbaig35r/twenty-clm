import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import { READ_ONLY, body, type ToolSpec } from './types.ts';

const inputSchema = {
  query: z
    .string()
    .min(2)
    .max(200)
    .describe(
      'The name as the user said it: a company, an abbreviation such as GE, or a person',
    ),
  limit: z.number().int().min(1).max(25).default(10),
};

export const resolveCounterparty: ToolSpec<typeof inputSchema> = {
  name: 'resolve_counterparty',
  title: 'Resolve counterparty',
  description: [
    'Returns every Company and Person a name could refer to, with how each matched, its contracts, the names its documents used and the records it might be confused with, plus resolution: single, ambiguous or none. Match kinds, strongest first: exact_name, same_key (legal form and punctuation stripped), alias (a name the documents used), near_key, name_contains, domain; possibly_same_as lists the records the name keys say may be the same entity.',
    'Use it before search_contracts whenever a question names a counterparty: pass the chosen candidate id as counterparty_id. The tool never chooses. With resolution ambiguous, ask the user which record they mean or answer per candidate, naming each; never pick the first. single means one strong match with no possible duplicate, not that the name was unique in the world. The warnings count contracts that record no counterparty at all; those are invisible here and may still be found by name.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const result = (await ctx.twenty.call(
      'counterparties/resolve',
      body({ query: args.query, limit: args.limit }),
    )) as Record<string, unknown>;
    return toSnakeKeys(result);
  },
};
