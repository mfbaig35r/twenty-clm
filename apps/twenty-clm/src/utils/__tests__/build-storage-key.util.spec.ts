import { describe, expect, it } from 'vitest';

import {
  buildStorageKey,
  storageKeyBelongsTo,
} from 'src/utils/build-storage-key.util';

describe('buildStorageKey', () => {
  it('nests the file under the contract and a unique segment', () => {
    expect(buildStorageKey('c1', 'Acme MSA.docx', 'u1')).toBe(
      'contracts/c1/u1/Acme_MSA.docx',
    );
  });

  it('strips characters that are unsafe in object keys', () => {
    expect(buildStorageKey('c1', '../../etc/passwd', 'u1')).toBe(
      'contracts/c1/u1/etc_passwd',
    );
  });

  it('falls back to a name when nothing safe is left', () => {
    expect(buildStorageKey('c1', '///', 'u1')).toBe('contracts/c1/u1/document');
  });
});

describe('storageKeyBelongsTo', () => {
  const id = '71e757d8-0659-41c7-8f69-28a2b3297dfc';
  it('accepts only keys under the record it is attached to', () => {
    expect(
      storageKeyBelongsTo(`contracts/${id}/abc/file.docx`, 'contracts', id),
    ).toBe(true);
    expect(
      storageKeyBelongsTo(`templates/${id}/abc/file.docx`, 'templates', id),
    ).toBe(true);
    expect(
      storageKeyBelongsTo(
        'contracts/00000000-0000-4000-8000-000000000000/abc/file.docx',
        'contracts',
        id,
      ),
    ).toBe(false);
    expect(
      storageKeyBelongsTo(
        `contracts/${id}/../other/file.docx`,
        'contracts',
        id,
      ),
    ).toBe(false);
    expect(storageKeyBelongsTo(`contracts/${id}/`, 'contracts', id)).toBe(
      false,
    );
    expect(
      storageKeyBelongsTo(`templates/${id}/abc/file.docx`, 'contracts', id),
    ).toBe(false);
    expect(
      storageKeyBelongsTo('contracts//abc/file.docx', 'contracts', ''),
    ).toBe(false);
  });
});
