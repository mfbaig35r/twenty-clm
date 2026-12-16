import { describe, expect, it } from 'vitest';

import { plan, planText } from '../plan.ts';
import { type SurveyedFile } from '../types.ts';

const file = (
  relativePath: string,
  over: Partial<SurveyedFile> = {},
): SurveyedFile => ({
  relativePath,
  absolutePath: `/x/${relativePath}`,
  size: 100,
  isSymbolicLink: false,
  sha256: relativePath,
  contentType: 'application/pdf',
  reading: 'PDF_TEXT',
  pages: 3,
  skipReason: null,
  ...over,
});

describe('plan', () => {
  const files = [
    file('a/MSA.docx', { reading: 'WORD', pages: null }),
    file('b/MSA copy.docx', {
      reading: 'WORD',
      pages: null,
      sha256: 'a/MSA.docx',
    }),
    file('a/Lease.pdf'),
    file('a/Scan.pdf', { reading: 'PDF_SCAN' }),
    file('.DS_Store', {
      skipReason: 'system file',
      sha256: null,
      reading: 'OTHER',
    }),
    file('budget.xlsx', {
      skipReason: 'not a Word document or PDF (.xlsx)',
      sha256: null,
      reading: 'OTHER',
    }),
  ];

  it('counts what would be imported, skipped and duplicated', () => {
    const p = plan(files, 3000);
    expect(p).toMatchObject({
      filesFound: 6,
      toImport: 3,
      pdfsWithText: 1,
      scans: 1,
      pages: 6,
      duplicatesWithin: [{ path: 'b/MSA copy.docx', sameAs: 'a/MSA.docx' }],
      minutesAtPace: 1,
    });
    expect(p.skipped.map((s) => s.reason)).toEqual([
      'system file',
      'not a Word document or PDF (.xlsx)',
    ]);
  });

  it('reads as a summary', () => {
    const text = planText(plan(files, 3000), '/Volumes/Legal');
    expect(text).toContain(
      'To import: 3 (1 Word, 1 PDF with text, 1 scanned PDF)',
    );
    expect(text).toContain('  system file: 1');
    expect(text).toContain('nothing is read from them until OCR: 1 file(s).');
  });
});
