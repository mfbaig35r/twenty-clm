import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import {
  READ_ONLY,
  body,
  signCursor,
  upstreamCursor,
  type ToolSpec,
} from './types.ts';
import { CONTRACT_STATUSES, CONTRACT_TYPES } from './vocabulary.ts';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'ISO calendar date, YYYY-MM-DD');

const inputSchema = {
  query: z
    .string()
    .max(200)
    .optional()
    .describe(
      'Words matched by pattern in the contract name, summary and counterparty name; not a relevance ranking',
    ),
  counterparty_id: z
    .string()
    .uuid()
    .optional()
    .describe('Company id of the counterparty'),
  contract_types: z.array(z.enum(CONTRACT_TYPES)).optional(),
  statuses: z
    .array(z.enum(CONTRACT_STATUSES))
    .optional()
    .describe('Live contracts are SIGNED, ACTIVE, EXPIRING and RENEWED'),
  governing_law: z
    .string()
    .max(100)
    .optional()
    .describe('Pattern match on the governing law text'),
  effective_from: isoDate.optional(),
  effective_to: isoDate.optional(),
  end_from: isoDate.optional(),
  end_to: isoDate.optional(),
  value_min: z.number().optional().describe('Major units; requires currency'),
  value_max: z.number().optional().describe('Major units; requires currency'),
  currency: z
    .string()
    .length(3)
    .optional()
    .describe('ISO code; required with value_min or value_max'),
  matter_id: z.string().uuid().optional(),
  order_by: z
    .enum(['name', 'end_date', 'effective_date', 'value', 'updated'])
    .default('name'),
  direction: z.enum(['asc', 'desc']).default('asc'),
  limit: z.number().int().min(1).max(50).default(20),
  cursor: z
    .string()
    .optional()
    .describe('next_cursor from the previous page of the same query'),
};

const ORDER = {
  name: 'name',
  end_date: 'endDate',
  effective_date: 'effectiveDate',
  value: 'value',
  updated: 'updated',
} as const;

export const searchContracts: ToolSpec<typeof inputSchema> = {
  name: 'search_contracts',
  title: 'Search contracts',
  description: [
    'Returns compact contract rows (id, name, type, status, counterparty, dates, notice period, auto-renew, value with currency, governing law, latest version with its index state) with an exact total, a cursor and warnings; never digests or clauses.',
    'Use it to find or list agreements by typed filters; do not use it for clause language (search_clauses) or for one contract you already have the id of (get_contract). Follow next_cursor until complete is true before claiming a list is exhaustive.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const after = upstreamCursor(ctx, 'search_contracts', args);
    const result = (await ctx.twenty.call(
      'contracts/search',
      body({
        query: args.query,
        counterpartyId: args.counterparty_id,
        contractTypes: args.contract_types,
        statuses: args.statuses,
        governingLaw: args.governing_law,
        effectiveFrom: args.effective_from,
        effectiveTo: args.effective_to,
        endFrom: args.end_from,
        endTo: args.end_to,
        valueMin: args.value_min,
        valueMax: args.value_max,
        currency: args.currency,
        matterId: args.matter_id,
        orderBy: ORDER[args.order_by],
        direction: args.direction,
        limit: args.limit,
        after,
      }),
    )) as { nextCursor?: string | null } & Record<string, unknown>;
    const { nextCursor, ...rest } = result;
    return {
      ...toSnakeKeys(rest),
      next_cursor: signCursor(ctx, 'search_contracts', args, nextCursor),
    };
  },
};
