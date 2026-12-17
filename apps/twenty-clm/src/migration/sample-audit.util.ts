import { type SampleAudit } from 'src/types/sample-audit';

export const MIN_DECIDED = 10;
export const MIN_ACCURACY = 0.9;

/**
 * Measures a sample from the statuses of its proposals: an accepted proposal was right, a rejected one wrong, one
 * still proposed not yet checked. The rest may be accepted only once the whole sample, or at least ten of it, is
 * decided and at least nine in ten were right.
 */
export const sampleAudit = (
  statuses: readonly (string | null | undefined)[],
): SampleAudit => {
  const accepted = statuses.filter((s) => s === 'ACCEPTED').length;
  const rejected = statuses.filter((s) => s === 'REJECTED').length;
  const decided = accepted + rejected;
  const accuracy = decided ? accepted / decided : null;
  return {
    size: statuses.length,
    decided,
    accepted,
    rejected,
    accuracy,
    allowsRest:
      decided >= Math.min(MIN_DECIDED, statuses.length) &&
      decided > 0 &&
      (accuracy ?? 0) >= MIN_ACCURACY,
  };
};
