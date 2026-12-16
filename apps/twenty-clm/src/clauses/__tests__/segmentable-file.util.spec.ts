import { describe, expect, it } from 'vitest';

import { segmentableFile } from 'src/clauses/segmentable-file.util';

describe('segmentableFile', () => {
  it('knows Word documents and PDFs by type or extension', () => {
    expect(segmentableFile('application/pdf', 'scan')).toBe('pdf');
    expect(segmentableFile('', 'Signed MSA.PDF')).toBe('pdf');
    expect(segmentableFile(null, 'draft.docx')).toBe('docx');
    expect(segmentableFile('image/png', 'scan.png')).toBeNull();
    expect(segmentableFile(undefined, undefined)).toBeNull();
  });
});
