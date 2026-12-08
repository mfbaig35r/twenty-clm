import { BLOCK_SEGMENTATION_FLOOR } from 'src/portfolio/contract-health.util';

/** What the index knows about one version; enough to say whether a clause-level answer covers it. */
export type VersionIndexRow = {
  clauseCount: number | null;
  clauseCoverage: number | null;
};

/**
 * Carried on every clause-level answer. A zero-result search means "not found where we looked", and this says
 * where we looked. `claim_of_absence_supported` is true only when every version in scope has been cut into
 * clauses and no server-side cap trimmed the search; otherwise a model must not report a clause as absent.
 */
export type CoverageBlock = {
  scope: string;
  versions_in_scope: number;
  versions_indexed: number;
  versions_unindexed: number;
  versions_block_segmented: number;
  claim_of_absence_supported: boolean;
};

export const coverageBlock = (
  scope: string,
  versions: readonly VersionIndexRow[],
  capped: boolean,
): CoverageBlock => {
  const indexed = versions.filter((v) => (v.clauseCount ?? 0) > 0);
  const blockSegmented = indexed.filter(
    (v) =>
      v.clauseCoverage !== null && v.clauseCoverage < BLOCK_SEGMENTATION_FLOOR,
  );
  return {
    scope,
    versions_in_scope: versions.length,
    versions_indexed: indexed.length,
    versions_unindexed: versions.length - indexed.length,
    versions_block_segmented: blockSegmented.length,
    claim_of_absence_supported:
      !capped && versions.length > 0 && indexed.length === versions.length,
  };
};
