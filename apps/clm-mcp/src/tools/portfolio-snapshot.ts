import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import { READ_ONLY, body, type ToolSpec } from './types.ts';

const inputSchema = {
  matter_id: z
    .string()
    .uuid()
    .optional()
    .describe(
      'Limit every count to one matter; omit for the whole workspace the caller may see',
    ),
  as_of: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      'ISO calendar date to count renewal windows from; defaults to today in UTC',
    ),
};

export const portfolioSnapshot: ToolSpec<typeof inputSchema> = {
  name: 'portfolio_snapshot',
  title: 'Portfolio snapshot',
  description: [
    'Returns counts over the whole repository the caller may see: contracts by status and type, how many are live and how many of those have no end date, notice and expiry deadlines due within 30, 60 and 90 days, value totals per currency (never mixed), the state of the clause index (versions indexed, unindexed, block-segmented) and open review items, plus five sample contracts with ids and names.',
    'Call this first, before any search, to orient; do not use it to find a particular contract or clause (search_contracts, search_clauses) and do not add its counts up with search totals. All numbers are computed on the server over every row, never from a first page.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const result = await ctx.twenty.call(
      'portfolio/snapshot',
      body({ matterId: args.matter_id, asOf: args.as_of }),
    );
    return toSnakeKeys(result as Record<string, unknown>);
  },
};
