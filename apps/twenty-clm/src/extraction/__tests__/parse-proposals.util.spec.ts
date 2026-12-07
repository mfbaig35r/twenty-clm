import { describe, expect, it } from 'vitest';

import { parseProposals } from 'src/extraction/parse-proposals.util';

describe('parseProposals', () => {
  it('keeps well-formed proposals for known fields and drops the rest', () => {
    const reply =
      'Here you go:\n[{"field":"governingLaw","value":"Scotland","confidence":0.9,"quote":"laws of Scotland"},{"field":"madeUp","value":"x","confidence":1,"quote":"q"},{"field":"endDate","value":"2027-01-01","confidence":2,"quote":""}]';
    expect(parseProposals(reply)).toEqual([
      {
        field: 'governingLaw',
        value: 'Scotland',
        confidence: 0.9,
        quote: 'laws of Scotland',
      },
    ]);
    expect(parseProposals('no json here')).toEqual([]);
  });
});
