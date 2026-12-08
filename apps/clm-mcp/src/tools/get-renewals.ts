import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import {
  READ_ONLY,
  body,
  signCursor,
  upstreamCursor,
  type ToolSpec,
} from './types.ts';
import { CONTRACT_STATUSES } from './vocabulary.ts';

const inputSchema = {
  window_days: z.number().int().min(1).max(365).default(90),
  kinds: z
    .array(z.enum(['notice', 'expiry']))
    .default(['notice', 'expiry'])
    .describe(
      'notice: the last day to serve notice (end date minus notice period); expiry: the end date of a contract that does not auto-renew',
    ),
  statuses: z
    .array(z.enum(CONTRACT_STATUSES))
    .optional()
    .describe(
      'Defaults to the live statuses: SIGNED, ACTIVE, EXPIRING, RENEWED',
    ),
  matter_id: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
  as_of: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe('Calendar date to count from; defaults to today in UTC'),
};

export const getRenewals: ToolSpec<typeof inputSchema> = {
  name: 'get_renewals',
  title: 'Get renewals',
  description: [
    'Returns the notice and expiry deadlines falling within a window, computed on the server from each live contract’s end date, notice period and auto-renew flag, in date order, each with days_until, whether the notice was already missed, and whether the daily sweep has an obligation for it; warnings name the live contracts that have no end date and so cannot be scheduled, and any contract whose dates are defective.',
    'Use it for "what renews or expires soon"; do not infer deadlines from search_contracts rows yourself. It reads recorded fields only: an empty list with an unscheduled_contracts warning means the dates are missing, not that nothing is due, and a term or renewal clause may state dates the fields lack (search_clauses, clause_types TERM and TERMINATION, query "renew").',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const offset = upstreamCursor(ctx, 'get_renewals', args);
    const result = (await ctx.twenty.call(
      'renewals/upcoming',
      body({
        windowDays: args.window_days,
        kinds: args.kinds,
        statuses: args.statuses,
        matterId: args.matter_id,
        limit: args.limit,
        offset: offset ? Number(offset) : undefined,
        asOf: args.as_of,
      }),
    )) as { nextCursor?: string | null } & Record<string, unknown>;
    const { nextCursor, ...rest } = result;
    return {
      ...toSnakeKeys(rest),
      next_cursor: signCursor(ctx, 'get_renewals', args, nextCursor),
    };
  },
};
