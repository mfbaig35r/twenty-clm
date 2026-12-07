import { describe, expect, it } from 'vitest';

import {
  focusTextFromClauses,
  locateQuote,
} from 'src/clauses/clauses-for-extraction.util';

const clauses = [
  {
    id: 'a',
    clausePath: '0',
    clauseType: 'OTHER',
    ordinal: 0,
    text: 'AGREEMENT\nThis Agreement is between A Ltd ("A") and B Inc ("B").',
  },
  {
    id: 'b',
    clausePath: '1',
    clauseType: 'DEFINITIONS',
    ordinal: 1,
    text: 'Definitions\n"Term" has the meaning in clause 2.',
  },
  {
    id: 'c',
    clausePath: '2',
    clauseType: 'TERM',
    ordinal: 2,
    text: 'Term\nThis Agreement continues until December 31, 2029.',
  },
  {
    id: 'd',
    clausePath: '3',
    clauseType: 'OTHER',
    ordinal: 3,
    text: 'Deliveries\nWeekly.',
  },
  {
    id: 'e',
    clausePath: '4',
    clauseType: 'GOVERNING_LAW',
    ordinal: 4,
    text: 'Governing Law\nNew York law governs.',
  },
];

describe('focusTextFromClauses', () => {
  it('puts the preamble first, then the clauses that carry contract values, then the rest', () => {
    const text = focusTextFromClauses(clauses);
    const order = [
      'between A Ltd',
      'Definitions',
      'December 31, 2029',
      'New York law',
      'Weekly',
    ].map((s) => text.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });
});

describe('locateQuote', () => {
  it('finds the clause a quote came from regardless of whitespace and case', () => {
    expect(
      locateQuote(
        clauses,
        'this agreement continues   until december 31, 2029',
      ),
    ).toBe('c');
    expect(locateQuote(clauses, 'nothing like this')).toBeNull();
    expect(locateQuote(clauses, 'Weekly.')).toBeNull();
  });
});

describe('extraction over clauses', () => {
  it('finds the same values from the focus text and can cite the clause for each', async () => {
    const { buildNumberedDocx } =
      await import('src/clauses/__tests__/clauses.fixture');
    const { segmentDocx } = await import('src/clauses/segment-docx.util');
    const { stubProvider } = await import('src/extraction/stub-provider');
    const segmented = segmentDocx(buildNumberedDocx());
    const forExtraction = segmented.clauses.map((c) => ({
      id: `c${c.ordinal}`,
      clausePath: c.clausePath,
      clauseType: c.clauseType,
      ordinal: c.ordinal,
      text: c.text,
    }));
    const proposals = await stubProvider.extract(
      focusTextFromClauses(forExtraction),
    );
    const byField = Object.fromEntries(proposals.map((p) => [p.field, p]));
    expect(byField.effectiveDate?.value).toBe('2024-03-01');
    expect(byField.endDate?.value).toBe('2029-12-31');
    expect(byField.governingLaw?.value).toBe('New York');
    expect(byField.noticePeriodDays?.value).toBe('180');
    for (const p of proposals)
      expect(
        locateQuote(forExtraction, p.quote),
        `${p.field} quote "${p.quote}"`,
      ).not.toBeNull();
    expect(locateQuote(forExtraction, byField.endDate.quote)).toBe('c2');
  });
});
