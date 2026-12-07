import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';

import { extractPlaceholders } from 'src/utils/extract-placeholders.util';

const docx = (documentXml: string): Buffer => {
  const zip = new PizZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', documentXml);
  return zip.generate({ type: 'nodebuffer' });
};

describe('extractPlaceholders', () => {
  it('finds placeholders even when Word splits them across runs', () => {
    const xml =
      '<w:document><w:body><w:p><w:r><w:t>Between {counter</w:t></w:r><w:r><w:t>party} and {owner}</w:t></w:r></w:p><w:p><w:r><w:t>{owner} again</w:t></w:r></w:p></w:body></w:document>';
    expect(extractPlaceholders(docx(xml))).toEqual(['counterparty', 'owner']);
  });

  it('ignores braces that are not placeholders', () => {
    expect(
      extractPlaceholders(
        docx('<w:p><w:r><w:t>{ not one } {1bad} {}</w:t></w:r></w:p>'),
      ),
    ).toEqual([]);
  });
});
