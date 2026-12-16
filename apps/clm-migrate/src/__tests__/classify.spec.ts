import { describe, expect, it } from 'vitest';

import { classify, MAX_BYTES } from '../classify.ts';

describe('classify', () => {
  it('imports Word documents and PDFs', () => {
    expect(classify('Legal/MSA.docx', 10).kind).toBe('docx');
    expect(classify('Legal/Lease.PDF', 10).kind).toBe('pdf');
  });

  it('skips everything else with a reason a person can act on', () => {
    const reason = (path: string, size = 10, link = false) => {
      const v = classify(path, size, link);
      return v.kind === 'skip' ? v.reason : v.kind;
    };
    expect(reason('Legal/.DS_Store')).toBe('system file');
    expect(reason('Legal/~$MSA.docx')).toBe('system file');
    expect(reason('Legal/Old NDA.doc')).toBe(
      '.doc cannot be read yet: save it as .docx or PDF and run again',
    );
    expect(reason('Finance/budget.xlsx')).toBe(
      'not a Word document or PDF (.xlsx)',
    );
    expect(reason('README')).toBe('not a Word document or PDF (no extension)');
    expect(reason('Legal/blank.pdf', 0)).toBe('empty file');
    expect(reason('Legal/huge.pdf', MAX_BYTES + 1)).toBe('larger than 100 MB');
    expect(reason('Legal/link.pdf', 10, true)).toBe(
      'symbolic link, not followed',
    );
  });
});
