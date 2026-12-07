import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';

import { renderDocxTemplate } from 'src/utils/render-docx-template.util';

const minimalDocx = (body: string): Buffer => {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' });
};

describe('renderDocxTemplate', () => {
  it('fills placeholders and blanks unknown ones', () => {
    const out = renderDocxTemplate(
      minimalDocx(
        '<w:p><w:r><w:t>{contract_title} with {counterparty} {missing}.</w:t></w:r></w:p>',
      ),
      { contract_title: 'Acme MSA', counterparty: 'Acme' },
    );
    const xml = new PizZip(out).file('word/document.xml')!.asText();
    expect(xml).toContain('Acme MSA with Acme .');
    expect(xml).not.toContain('{');
  });
});
