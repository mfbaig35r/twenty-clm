import { describe, expect, it } from 'vitest';

import { versionLabel } from 'src/utils/version-label.util';

describe('versionLabel', () => {
  it('prefixes the version number', () => {
    expect(versionLabel(3, 'Acme MSA.docx')).toBe('v3 · Acme MSA.docx');
  });
});
