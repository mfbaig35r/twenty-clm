import {
  commitProposalDecision,
  previewProposalDecision,
} from './decide-proposal.ts';
import { getClauseEvidence } from './get-clause-evidence.ts';
import { getContract } from './get-contract.ts';
import { getObligations } from './get-obligations.ts';
import { getRenewals } from './get-renewals.ts';
import { portfolioSnapshot } from './portfolio-snapshot.ts';
import { resolveCounterparty } from './resolve-counterparty.ts';
import { searchClauses } from './search-clauses.ts';
import { searchContracts } from './search-contracts.ts';
import type { ToolSpec } from './types.ts';

/** The whole surface, in the order a first-time caller should learn it. */
export const TOOLS: readonly ToolSpec[] = [
  portfolioSnapshot,
  resolveCounterparty,
  searchContracts,
  getContract,
  searchClauses,
  getClauseEvidence,
  getRenewals,
  getObligations,
  previewProposalDecision,
  commitProposalDecision,
] as readonly ToolSpec[];
