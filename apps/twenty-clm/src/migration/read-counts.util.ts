import { type ReadCounts } from 'src/types/read-counts';

/** Counts created files by reading state; a created file with no state yet is waiting. */
export const readCounts = (
  statuses: readonly (string | null | undefined)[],
): ReadCounts => {
  const counts: ReadCounts = {
    pending: 0,
    read: 0,
    clausesOnly: 0,
    needsOcr: 0,
    failed: 0,
  };
  for (const s of statuses) {
    if (s === 'READ') counts.read += 1;
    else if (s === 'CLAUSES_ONLY') counts.clausesOnly += 1;
    else if (s === 'NEEDS_OCR') counts.needsOcr += 1;
    else if (s === 'FAILED') counts.failed += 1;
    else counts.pending += 1;
  }
  return counts;
};
