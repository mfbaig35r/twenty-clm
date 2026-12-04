import { describe, expect, it } from 'vitest';

import { buildStorageKey } from 'src/utils/build-storage-key.util';

describe('buildStorageKey', () => {
  it('nests the file under the contract and a unique segment', () => {
    expect(buildStorageKey('c1', 'Acme MSA.docx', 'u1')).toBe('contracts/c1/u1/Acme_MSA.docx');
  });

  it('strips characters that are unsafe in object keys', () => {
    expect(buildStorageKey('c1', '../../etc/passwd', 'u1')).toBe('contracts/c1/u1/etc_passwd');
  });

  it('falls back to a name when nothing safe is left', () => {
    expect(buildStorageKey('c1', '///', 'u1')).toBe('contracts/c1/u1/document');
  });
});
