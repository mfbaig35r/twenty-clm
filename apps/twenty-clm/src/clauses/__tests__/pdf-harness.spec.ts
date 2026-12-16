import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { segmentDocx } from 'src/clauses/segment-docx.util';
import { segmentPdf } from 'src/clauses/segment-pdf.util';

/**
 * PDF against Word on the same documents. Not a unit test: it runs only when PDF_HARNESS_DIR names a folder of
 * <name>.pdf and <name>.docx pairs, and writes a JSON report beside it. The Word cut is the reference; a PDF cut
 * that finds the same clause numbers and words is reading the text layer well.
 *   PDF_HARNESS_DIR=/path/to/pairs yarn vitest run --config vitest.unit.config.ts src/clauses/__tests__/pdf-harness.spec.ts
 */
const dir = process.env.PDF_HARNESS_DIR ?? '';

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe.skipIf(!dir)('pdf harness', () => {
  it('compares each PDF cut with its Word cut', async () => {
    const names = readdirSync(dir)
      .filter((f) => f.endsWith('.pdf'))
      .map((f) => f.slice(0, -4))
      .filter((n) => existsSync(join(dir, `${n}.docx`)))
      .sort();
    const rows = [];
    for (const name of names) {
      const word = segmentDocx(readFileSync(join(dir, `${name}.docx`)));
      const pdf = await segmentPdf(readFileSync(join(dir, `${name}.pdf`)));
      const numbers = (cut: typeof word) =>
        new Set(cut.clauses.map((c) => c.number).filter(Boolean));
      const a = numbers(word);
      const b = numbers(pdf);
      const shared = [...a].filter((n) => b.has(n)).length;
      rows.push({
        name,
        wordClauses: word.clauses.length,
        pdfClauses: pdf.clauses.length,
        numberAgreement:
          a.size + b.size === 0
            ? 1
            : Number(((2 * shared) / (a.size + b.size)).toFixed(3)),
        wordWords: wordCount(word.plainText),
        pdfWords: wordCount(pdf.plainText),
        pdfCoverage: Number(pdf.coverage.toFixed(3)),
        pdfFallback: pdf.fallback,
      });
    }
    writeFileSync(
      join(dir, '..', 'pdf-harness-report.json'),
      JSON.stringify(rows, null, 2),
    );
    expect(rows.length).toBe(names.length);
  }, 300_000);
});
