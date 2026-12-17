import { type IndexResult } from 'src/clauses/index-version-clauses.service';
import { type ProposeObligationsResult } from 'src/clauses/propose-version-obligations.service';
import { type ReadState } from 'src/types/read-state';

/**
 * The reading state of a migrated file from what indexing, the model steps and the obligations pass came back with.
 * A scan needs OCR; a document with no clauses failed; no model means clauses and rule facts only; a failed model
 * step is a failure to retry, named in the note.
 */
export const readState = (
  index: IndexResult,
  obligations:
    ProposeObligationsResult | { status: 'error'; message: string } | null,
  reading: string | null = null,
): ReadState => {
  if (
    index.skipped === 'no text layer (a scan needs OCR)' ||
    (reading === 'PDF_SCAN' && index.clauses === 0)
  )
    return {
      readStatus: 'NEEDS_OCR',
      readNote: 'A scan: nothing to read until OCR',
    };
  if (index.skipped && index.skipped !== 'already indexed')
    return { readStatus: 'FAILED', readNote: `Not indexed: ${index.skipped}` };
  if (index.clauses === 0)
    return {
      readStatus: 'FAILED',
      readNote: 'No clauses found in the document',
    };
  const counted =
    index.skipped === 'already indexed'
      ? `${index.clauses} clauses (cut on import)`
      : `${index.clauses} clauses, ${index.entities} facts, ${Math.round(index.coverage * 1000) / 10}% of the text in a clause`;
  if (!index.model && (!obligations || obligations.status === 'off'))
    return {
      readStatus: 'CLAUSES_ONLY',
      readNote: `${counted}. No model configured: types and facts from the rules only`,
    };
  const failed = [
    ...(index.model?.failed ?? []),
    ...(obligations?.status === 'error' ? ['obligations'] : []),
  ];
  if (failed.length)
    return {
      readStatus: 'FAILED',
      readNote: `${counted}. Model step${failed.length > 1 ? 's' : ''} failed: ${failed.join(', ')}${obligations?.status === 'error' ? ` (${obligations.message})` : ''}`,
    };
  const proposed =
    obligations?.status === 'done'
      ? `, ${obligations.proposed} obligations proposed`
      : '';
  return { readStatus: 'READ', readNote: `${counted}${proposed}` };
};
