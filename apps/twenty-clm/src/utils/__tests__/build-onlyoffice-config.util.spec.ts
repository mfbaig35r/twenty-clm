import { describe, expect, it } from 'vitest';

import { buildOnlyofficeConfig } from 'src/utils/build-onlyoffice-config.util';

describe('buildOnlyofficeConfig', () => {
  const config = buildOnlyofficeConfig({
    documentVersionId: 'v-1',
    sha256: 'abcdef0123456789',
    fileName: 'Acme MSA.docx',
    documentUrl: 'http://minio/clm-versions/x.docx',
    callbackUrl: 'http://twenty/s/editor/callback?session=t',
    userName: 'Tim',
  });

  it('keys the document on the version and its hash', () => {
    expect(config.document.key).toBe('v-1-abcdef0123');
    expect(config.document.fileType).toBe('docx');
    expect(config.documentType).toBe('word');
  });

  it('turns tracked changes on and force save', () => {
    expect(config.editorConfig.customization.forcesave).toBe(true);
    expect(
      (config.editorConfig.customization.review as { trackChanges: boolean })
        .trackChanges,
    ).toBe(true);
  });
});
