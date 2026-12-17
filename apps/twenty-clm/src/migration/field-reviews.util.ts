import { sampleAudit } from 'src/migration/sample-audit.util';
import { seededSample } from 'src/migration/seeded-sample.util';
import { type FieldReview, type ReviewProposal } from 'src/types/field-review';

export const SAMPLE_SIZE = 20;
export const REST_MIN_CONFIDENCE = 0.9;

/**
 * A run's proposals by contract field. The sample is drawn, the same way every time for the same run and field,
 * from proposals a person could have decided (never from auto-accepted ones, which would count as right without
 * anyone checking). The rest is what bulk acceptance may touch: pending, verified in their clause, at or above the
 * confidence bar, and outside the sample.
 */
export const fieldReviews = (
  runId: string,
  proposals: readonly (ReviewProposal & {
    field: string;
    autoAccepted: boolean;
  })[],
): FieldReview[] => {
  const fields = [...new Set(proposals.map((p) => p.field))].sort();
  return fields.map((field) => {
    const own = proposals.filter((p) => p.field === field);
    const humanPool = own.filter((p) => !p.autoAccepted);
    const sampleIds = new Set(
      seededSample(
        humanPool.map((p) => p.id),
        SAMPLE_SIZE,
        `${runId}:${field}`,
      ),
    );
    const sample = humanPool
      .filter((p) => sampleIds.has(p.id))
      .sort((a, b) => a.contractName.localeCompare(b.contractName))
      .map(({ field: _f, autoAccepted: _a, ...p }) => p);
    return {
      field,
      pending: own.filter((p) => p.status === 'PROPOSED').length,
      accepted: own.filter((p) => p.status === 'ACCEPTED' && !p.autoAccepted)
        .length,
      rejected: own.filter((p) => p.status === 'REJECTED').length,
      autoAccepted: own.filter((p) => p.autoAccepted).length,
      sample,
      audit: sampleAudit(sample.map((p) => p.status)),
      restIds: own
        .filter(
          (p) =>
            p.status === 'PROPOSED' &&
            p.verification === 'VERIFIED' &&
            (p.confidence ?? 0) >= REST_MIN_CONFIDENCE &&
            !sampleIds.has(p.id),
        )
        .map((p) => p.id),
    };
  });
};
