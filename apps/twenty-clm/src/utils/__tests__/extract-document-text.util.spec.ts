import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';

import {
  EXTRACTED_TEXT_LIMIT,
  extractDocumentText,
} from 'src/utils/extract-document-text.util';

const docx = (body: string): Buffer => {
  const zip = new PizZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file(
    'word/document.xml',
    `<w:document><w:body>${body}</w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' });
};

describe('extractDocumentText', () => {
  it('joins runs, keeps paragraph breaks and decodes entities', () => {
    const text = extractDocumentText(
      docx(
        '<w:p><w:r><w:t>Limitation of </w:t></w:r><w:r><w:t>liability &amp; indemnity</w:t></w:r></w:p><w:p><w:r><w:t>Uncapped.</w:t></w:r></w:p>',
      ),
      '',
      'msa.docx',
    );
    expect(text).toBe('Limitation of liability & indemnity\nUncapped.');
  });

  it('reads plain text files and caps the length', () => {
    const long = 'a'.repeat(EXTRACTED_TEXT_LIMIT + 50);
    expect(
      extractDocumentText(Buffer.from(long), 'text/plain', 'notes.txt'),
    ).toHaveLength(EXTRACTED_TEXT_LIMIT);
  });

  it('returns empty for formats it cannot read', () => {
    expect(
      extractDocumentText(
        Buffer.from('%PDF-1.7'),
        'application/pdf',
        'scan.pdf',
      ),
    ).toBe('');
  });
});
