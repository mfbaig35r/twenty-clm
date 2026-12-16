/** A migration item as the run's counts and report read it. */
export type MigrationItemRow = {
  name: string;
  outcome: 'CREATED' | 'DUPLICATE' | 'SKIPPED' | 'FAILED' | null;
  reason: string | null;
  reading: 'WORD' | 'PDF_TEXT' | 'PDF_SCAN' | 'OTHER' | null;
};
