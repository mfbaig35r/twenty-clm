/** What a sample of proposals says about the rest: how many were checked and how many of those were right. */
export type SampleAudit = {
  size: number;
  decided: number;
  accepted: number;
  rejected: number;
  /** Accepted over decided; null until anything is decided. */
  accuracy: number | null;
  /** Enough of the sample decided, and right often enough, to accept the rest. */
  allowsRest: boolean;
};
