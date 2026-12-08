import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import { READ_ONLY, body, type ToolSpec } from './types.ts';
import { CONTRACT_INCLUDES } from './vocabulary.ts';

const inputSchema = {
  contract_id: z
    .string()
    .uuid()
    .describe('From search_contracts or portfolio_snapshot'),
  detail: z
    .enum(['summary', 'full'])
    .default('summary')
    .describe(
      'summary: metadata, state and counts (about 1k tokens); full: every section below',
    ),
  include: z
    .array(z.enum(CONTRACT_INCLUDES))
    .optional()
    .describe(
      'Sections to add to a summary: digest (model-generated, cited), proposals (open, not yet facts), obligations (accepted and proposed kept apart), approvals, versions (with hashes), deadlines, actions (what could be done here and why it cannot)',
    ),
  as_of: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      'Date for overdue and deadline arithmetic; defaults to today in UTC',
    ),
};

export const getContract: ToolSpec<typeof inputSchema> = {
  name: 'get_contract',
  title: 'Get contract',
  description: [
    'Returns one contract with its state split three ways (lifecycle open or closed, phase = status, health ok / attention_required / blocked with the reasons), counts of open proposals, obligations and approvals, the latest version with its hash and index state, and the sections you ask for.',
    'Use it after search_contracts or when the id is known; do not use it to read clause text (search_clauses then get_clause_evidence). Values under proposals are not the contract’s facts until accepted; the digest is the model’s reading and cites clause paths.',
  ].join(' '),
  inputSchema,
  annotations: READ_ONLY,
  handler: async (args, ctx) => {
    const result = await ctx.twenty.call(
      'contracts/get',
      body({
        contractId: args.contract_id,
        detail: args.detail,
        include: args.include,
        asOf: args.as_of,
      }),
    );
    return toSnakeKeys(result as Record<string, unknown>);
  },
};
