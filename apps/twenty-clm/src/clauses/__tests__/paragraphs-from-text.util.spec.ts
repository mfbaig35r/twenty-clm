import { describe, expect, it } from 'vitest';

import { paragraphsFromText } from 'src/clauses/paragraphs-from-text.util';

describe('paragraphsFromText', () => {
  it('rebuilds OCR paragraphs: wrapped lines joined, headings and clauses apart, page numbers gone', () => {
    const text = [
      'LEASE AGREEMENT',
      '',
      'This Lease is made as of May 2, 2018 between Columbia REIT and',
      'DocuSign, Inc. for premises at 221 Main Street.',
      '1. Term. The term begins on the commence-',
      'ment date and runs for ten years.',
      '2. Rent. Tenant pays monthly rent of $50,000.',
      '',
      '3',
      '\f(a) Rent is due on the first day of each month.',
    ].join('\n');
    expect(paragraphsFromText(text).map((p) => p.text)).toEqual([
      'LEASE AGREEMENT',
      'This Lease is made as of May 2, 2018 between Columbia REIT and DocuSign, Inc. for premises at 221 Main Street.',
      '1. Term. The term begins on the commencement date and runs for ten years.',
      '2. Rent. Tenant pays monthly rent of $50,000.',
      '(a) Rent is due on the first day of each month.',
    ]);
  });

  it('runs a wrapped legend in capitals on, and keeps a short heading apart', () => {
    const text = [
      'CONFIDENTIAL INFORMATION HAS BEEN OMITTED PURSUANT TO RULE 406 UNDER THE',
      'SECURITIES ACT AND HAS BEEN FILED SEPARATELY WITH THE COMMISSION.',
      'DISTRIBUTOR AGREEMENT',
      'This Agreement is made as of February 2, 1999.',
    ].join('\n');
    expect(paragraphsFromText(text).map((p) => p.text)).toEqual([
      'CONFIDENTIAL INFORMATION HAS BEEN OMITTED PURSUANT TO RULE 406 UNDER THE SECURITIES ACT AND HAS BEEN FILED SEPARATELY WITH THE COMMISSION.',
      'DISTRIBUTOR AGREEMENT',
      'This Agreement is made as of February 2, 1999.',
    ]);
  });
});
