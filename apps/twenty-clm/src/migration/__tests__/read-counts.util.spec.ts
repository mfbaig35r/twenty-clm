import { describe, expect, it } from 'vitest';

import { readCounts } from 'src/migration/read-counts.util';

describe('readCounts', () => {
  it('counts created files by reading state, an unset state as waiting', () => {
    expect(
      readCounts([
        'READ',
        'READ',
        'CLAUSES_ONLY',
        'NEEDS_OCR',
        'FAILED',
        'PENDING',
        null,
        undefined,
      ]),
    ).toEqual({ pending: 3, read: 2, clausesOnly: 1, needsOcr: 1, failed: 1 });
  });
});
