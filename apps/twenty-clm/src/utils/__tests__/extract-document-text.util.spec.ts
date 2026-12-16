import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  it('joins runs, keeps paragraph breaks and decodes entities', async () => {
    const text = await extractDocumentText(
      docx(
        '<w:p><w:r><w:t>Limitation of </w:t></w:r><w:r><w:t>liability &amp; indemnity</w:t></w:r></w:p><w:p><w:r><w:t>Uncapped.</w:t></w:r></w:p>',
      ),
      '',
      'msa.docx',
    );
    expect(text).toBe('Limitation of liability & indemnity\nUncapped.');
  });

  it('reads plain text files and caps the length', async () => {
    const long = 'a'.repeat(EXTRACTED_TEXT_LIMIT + 50);
    expect(
      await extractDocumentText(Buffer.from(long), 'text/plain', 'notes.txt'),
    ).toHaveLength(EXTRACTED_TEXT_LIMIT);
  });

  it('reads the text layer of a PDF, one paragraph per line', async () => {
    const text = await extractDocumentText(
      readFileSync(
        join(
          __dirname,
          '../../clauses/__tests__/fixtures/numbered-agreement.pdf',
        ),
      ),
      'application/pdf',
      'msa.pdf',
    );
    expect(text.split('\n')[0]).toBe('MASTER SERVICES AGREEMENT');
    expect(text).toContain(
      'continues for an initial term of thirty-six (36) months, after which',
    );
    expect(text).not.toMatch(/Page \d of \d/);
  });

  it('returns empty for formats it cannot read and for a broken PDF', async () => {
    expect(
      await extractDocumentText(Buffer.from('png'), 'image/png', 'scan.png'),
    ).toBe('');
    expect(
      await extractDocumentText(
        Buffer.from('%PDF-1.7'),
        'application/pdf',
        'broken.pdf',
      ),
    ).toBe('');
  });
});
