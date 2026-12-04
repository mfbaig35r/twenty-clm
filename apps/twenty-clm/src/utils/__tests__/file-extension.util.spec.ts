import { describe, expect, it } from 'vitest';

import { fileExtension } from 'src/utils/file-extension.util';

describe('fileExtension', () => {
  it('lowercases the last extension', () => {
    expect(fileExtension('Acme MSA.DOCX')).toBe('docx');
    expect(fileExtension('archive.tar.gz')).toBe('gz');
  });
  it('returns empty when there is none', () => {
    expect(fileExtension('README')).toBe('');
  });
});
