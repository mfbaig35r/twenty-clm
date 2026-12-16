import { describe, expect, it } from 'vitest';

import { contractTitle } from '../contract-title.ts';

describe('contractTitle', () => {
  it('reads a file name as a contract name', () => {
    expect(
      contractTitle('Legal/2019/Master_Services_Agreement - Acme.docx'),
    ).toBe('Master Services Agreement - Acme');
    expect(contractTitle('Copy of NDA (2).pdf')).toBe('NDA');
    expect(contractTitle('Legal/___.pdf')).toBe('___');
  });
});
