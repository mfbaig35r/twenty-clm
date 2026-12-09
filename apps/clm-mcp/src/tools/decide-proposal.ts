import { z } from 'zod';

import { toSnakeKeys } from '../envelope.ts';
import type { ToolSpec } from './types.ts';

const previewInput = {
  proposal_id: z
    .string()
    .uuid()
    .describe(
      'An open extraction proposal, from get_contract with include proposals',
    ),
  decision: z.enum(['ACCEPT', 'REJECT']),
};

export const previewProposalDecision: ToolSpec<typeof previewInput> = {
  name: 'preview_proposal_decision',
  title: 'Preview a proposal decision',
  description: [
    'Returns what accepting or rejecting an extraction proposal would change: the contract, the field, the value before and after, the evidence (quote, clause path, verification, the model’s self-assessment), whether the signed-in member may do it, and a confirmation token valid for ten minutes. Writes nothing.',
    'Use it before any commit, and show the preview to the user; do not call commit_proposal_decision until the user has confirmed in their own words. A status of permission_denied means the member may not change this contract; do not look for another way.',
  ].join(' '),
  inputSchema: previewInput,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  handler: async (args, ctx) => {
    const result = (await ctx.twenty.call('proposals/preview-decision', {
      proposalId: args.proposal_id,
      decision: args.decision,
    })) as Record<string, unknown>;
    return toSnakeKeys(result);
  },
};

const commitInput = {
  confirmation_token: z
    .string()
    .min(20)
    .describe(
      'The token from preview_proposal_decision, after the user confirmed',
    ),
};

export const commitProposalDecision: ToolSpec<typeof commitInput> = {
  name: 'commit_proposal_decision',
  title: 'Commit a proposal decision',
  description: [
    'Returns the audit receipt of a previewed proposal decision after executing exactly it, identified by its confirmation token: the proposal, the contract, the field, before and after, and the audit event id, sequence and hash. The server verifies the token, that it was issued to this caller, that the records are unchanged since the preview, and the member’s authorization, again, at execution.',
    'Call it only after the user confirmed a preview. A replay with the same token returns the receipt already written and changes nothing. If the answer is stale_state, preview again and show the user the new preview; if it is permission_denied or expired, stop and say so. Never assert that something was accepted without this receipt.',
  ].join(' '),
  inputSchema: commitInput,
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  handler: async (args, ctx) => {
    const result = (await ctx.twenty.call('proposals/commit-decision', {
      confirmationToken: args.confirmation_token,
    })) as Record<string, unknown>;
    return toSnakeKeys(result);
  },
};
