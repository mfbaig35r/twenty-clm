import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import {
  READ_ONLY,
  body,
  signCursor,
  upstreamCursor,
  type ToolSpec,
} from './types.ts';
import { OBLIGATION_KINDS, OBLIGATION_STATUSES } from './vocabulary.ts';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'ISO calendar date, YYYY-MM-DD');

const inputSchema = {
  contract_id: z.string().uuid().optional(),
  matter_id: z.string().uuid().optional(),
  standing: z
    .enum(['accepted', 'proposed', 'both'])
    .default('accepted')
    .describe(
      'accepted (default): commitments a person entered or confirmed; proposed: model readings awaiting review; both',
    ),
  kinds: z.array(z.enum(OBLIGATION_KINDS)).optional(),
  statuses: z.array(z.enum(OBLIGATION_STATUSES)).optional(),
  due_from: isoDate.optional(),
  due_to: isoDate.optional(),
  overdue_only: z
    .boolean()
    .default(false)
    .describe('Accepted obligations OVERDUE, or OPEN and due before as_of'),
  as_of: isoDate.optional().describe('Defaults to today in UTC'),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
};

export const getObligations: ToolSpec<typeof inputSchema> = {
  name: 'get_obligations',
  title: 'Get obligations',
  description: [
    'Returns obligations in due-date order with proposed and accepted kept apart, each row marked with its standing, plus a counts block with the accepted, proposed and overdue-accepted totals for the scope.',
    'Rows carry the dates, parties, trigger, source, owner and source clause. Default standing is accepted (commitments only); a no_accepted_obligations warning means none accepted yet, never no obligations. Do not present a proposed obligation as a commitment or add rows across standings. Due dates are recorded fields; a clause may state one the field lacks (search_clauses).',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const after = upstreamCursor(ctx, 'get_obligations', args);
    const result = (await ctx.twenty.call(
      'obligations/list',
      body({
        contractId: args.contract_id,
        matterId: args.matter_id,
        standing: args.standing,
        kinds: args.kinds,
        statuses: args.statuses,
        dueFrom: args.due_from,
        dueTo: args.due_to,
        overdueOnly: args.overdue_only,
        asOf: args.as_of,
        limit: args.limit,
        after,
      }),
    )) as { nextCursor?: string | null } & Record<string, unknown>;
    const { nextCursor, ...rest } = result;
    return {
      ...toSnakeKeys(rest),
      next_cursor: signCursor(ctx, 'get_obligations', args, nextCursor),
    };
  },
};
