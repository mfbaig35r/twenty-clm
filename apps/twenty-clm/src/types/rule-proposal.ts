import { type ProposableField } from 'src/extraction/types';

/** A value the rules read for a contract field, with the passage and clause it came from. */
export type RuleProposal = {
  field: ProposableField;
  value: string;
  quote: string;
  clauseId: string | null;
  confidence: number;
};
