import { describe, expect, it } from 'vitest';

import { type IndexResult } from 'src/clauses/index-version-clauses.service';
import { readState } from 'src/migration/read-state.util';

const index = (over: Partial<IndexResult> = {}): IndexResult => ({
  documentVersionId: 'v',
  clauses: 120,
  entities: 40,
  coverage: 0.9987,
  fallback: false,
  ...over,
});

describe('readState', () => {
  it('reads a scan as needing OCR', () => {
    expect(
      readState(
        index({ clauses: 0, skipped: 'no text layer (a scan needs OCR)' }),
        null,
      ).readStatus,
    ).toBe('NEEDS_OCR');
  });

  it('stops at clauses when no model is configured', () => {
    expect(readState(index(), { status: 'off' })).toEqual({
      readStatus: 'CLAUSES_ONLY',
      readNote:
        '120 clauses, 40 facts, 99.9% of the text in a clause. No model configured: types and facts from the rules only',
    });
  });

  it('is read when every model step ran', () => {
    const state = readState(index({ model: { status: 'done', failed: [] } }), {
      status: 'done',
      documentVersionId: 'v',
      proposed: 7,
      duplicates: 0,
      model: 'm',
      items: [],
    });
    expect(state).toEqual({
      readStatus: 'READ',
      readNote:
        '120 clauses, 40 facts, 99.9% of the text in a clause, 7 obligations proposed',
    });
  });

  it('fails, naming the steps, when a model step failed', () => {
    const state = readState(
      index({ model: { status: 'failed', failed: ['digest'] } }),
      {
        status: 'error',
        message: 'timed out after 120 s',
      },
    );
    expect(state.readStatus).toBe('FAILED');
    expect(state.readNote).toContain(
      'Model steps failed: digest, obligations (timed out after 120 s)',
    );
  });

  it('reads a scan cut on import, with no clauses, as needing OCR', () => {
    expect(
      readState(
        index({ clauses: 0, skipped: 'already indexed' }),
        null,
        'PDF_SCAN',
      ).readStatus,
    ).toBe('NEEDS_OCR');
  });

  it('fails a document with no clauses that is not a scan', () => {
    expect(
      readState(
        index({ clauses: 0, skipped: 'already indexed' }),
        null,
        'WORD',
      ),
    ).toEqual({
      readStatus: 'FAILED',
      readNote: 'No clauses found in the document',
    });
  });

  it('fails a file indexing would not take', () => {
    expect(
      readState(index({ skipped: 'not a Word document or PDF' }), null),
    ).toEqual({
      readStatus: 'FAILED',
      readNote: 'Not indexed: not a Word document or PDF',
    });
  });
});
