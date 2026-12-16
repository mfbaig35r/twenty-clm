/** How a file can be read once stored: the values of Migration Item `reading`. */
export type Reading = 'WORD' | 'PDF_TEXT' | 'PDF_SCAN' | 'OTHER';

/** What became of a file: the values of Migration Item `outcome`. */
export type Outcome = 'CREATED' | 'DUPLICATE' | 'SKIPPED' | 'FAILED';

/** A file found under the source. */
export type FoundFile = {
  relativePath: string;
  absolutePath: string;
  size: number;
  isSymbolicLink: boolean;
};

/** A found file, read once: its fingerprint, how it reads, and why it will be skipped if it will. */
export type SurveyedFile = FoundFile & {
  sha256: string | null;
  contentType: string;
  reading: Reading;
  pages: number | null;
  skipReason: string | null;
};

/** One file's record, as the app's /migration/items/record route takes it. */
export type ItemRecord = {
  name: string;
  sha256: string | null;
  sizeBytes: number;
  contentType: string;
  reading: Reading;
  outcome: Outcome;
  reason: string | null;
  contractId: string | null;
  documentVersionId: string | null;
};
