import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { segmentPdf } from 'src/clauses/segment-pdf.util';

// fixtures/numbered-agreement.pdf is numbered-agreement.html printed by Chromium with a running header and a
// "Page n of m" footer; regenerate it from the HTML if the agreement changes.
describe('segmentPdf', () => {
  it('cuts a printed agreement into the clauses its numbering states', async () => {
    const result = await segmentPdf(
      readFileSync(join(__dirname, 'fixtures/numbered-agreement.pdf')),
    );
    expect(result.fallback).toBe(false);
    expect(result.coverage).toBe(1);
    expect(result.clauses.map((c) => c.number)).toEqual([
      null,
      '1',
      '1.1',
      '1.2',
      '2',
      '(a)',
      '(b)',
      'ARTICLE 3',
      '3',
      '4',
      '5',
      '6',
      null,
    ]);
    const term = result.clauses.find((c) => c.number === '2');
    expect(term?.heading).toBe('Term');
    expect(term?.text).toContain('thirty-six (36) months');
    expect(result.plainText).not.toMatch(/Page \d of \d|Northwind \/ Harbor/);
    expect(result.clauses[result.clauses.length - 1].clauseType).toBe(
      'SIGNATURES',
    );
  });
});
