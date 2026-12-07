import { describe, expect, it } from 'vitest';

import { indexState } from 'src/clauses/index-version-clauses.service';

describe('indexState', () => {
  it('treats the written count as the marker of a finished index', () => {
    expect(indexState(12, true)).toBe('indexed');
    expect(indexState(0, false)).toBe('indexed'); // a non-docx version, marked seen
    expect(indexState(null, false)).toBe('fresh');
    expect(indexState(undefined, false)).toBe('fresh');
  });
  it('recognises a run that died between writing rows and writing the count', () => {
    expect(indexState(null, true)).toBe('partial');
  });
});
