import { type SampleAudit } from 'src/types/sample-audit';

/** One proposal as the run review shows it. */
export type ReviewProposal = {
  id: string;
  contractId: string;
  contractName: string;
  proposedValue: string;
  currentValue: string;
  confidence: number | null;
  verification: string | null;
  quote: string;
  status: string;
};

/** A run's proposals for one contract field: counts, the sample a person checks, and what accepting the rest means. */
export type FieldReview = {
  field: string;
  pending: number;
  accepted: number;
  rejected: number;
  autoAccepted: number;
  sample: ReviewProposal[];
  audit: SampleAudit;
  /** Pending, verified in their clause, at or above the confidence bar, and not in the sample. */
  restIds: string[];
};
