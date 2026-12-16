/** A run's files by outcome, and whether every file found is accounted for. */
export type MigrationCounts = {
  filesFound: number;
  recorded: number;
  created: number;
  duplicates: number;
  skipped: number;
  failed: number;
  /** Files found but never recorded: zero when the run reconciles. */
  unaccounted: number;
  /** Created PDFs with no text layer: stored, but nothing read from them until OCR. */
  scans: number;
  reconciled: boolean;
};
