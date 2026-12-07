import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';

import { buildCommentedDocx } from 'src/utils/__tests__/fixtures/commented-docx.fixture';
import { stripInternalComments } from 'src/utils/strip-internal-comments.util';

const text = (bytes: Buffer, part: string) =>
  new PizZip(bytes).file(part)?.asText() ?? null;

describe('stripInternalComments', () => {
  it('removes comments flagged by author prefix or by the add-in marker, keeps the rest and the redline', () => {
    const result = stripInternalComments(buildCommentedDocx());
    expect(result.removed.map((c) => c.id).sort()).toEqual(['0', '2']);
    expect(result.kept).toBe(1);

    const doc = text(result.bytes, 'word/document.xml')!;
    expect(doc).not.toMatch(
      /w:commentRangeStart w:id="0"|w:commentRangeEnd w:id="2"|commentReference w:id="0"|commentReference w:id="2"/,
    );
    expect(doc).toContain('<w:commentReference w:id="1"/>');
    expect(doc).toContain('<w:ins ');
    expect(doc).toContain('<w:delText>30</w:delText>');

    const comments = text(result.bytes, 'word/comments.xml')!;
    expect(comments).not.toContain('Our floor is 30');
    expect(comments).not.toContain('flagged by the add-in');
    expect(comments).toContain('Can we do 60?');
    expect(text(result.bytes, 'word/commentsExtended.xml')).not.toContain(
      '0A000001',
    );
    expect(text(result.bytes, 'word/commentsIds.xml')).not.toContain(
      '1F000003',
    );
    expect(text(result.bytes, 'word/commentsExtensible.xml')).toContain(
      '1F000002',
    );

    expect(text(result.bytes, 'customXml/item1.xml')).toBeNull();
    expect(text(result.bytes, 'word/_rels/document.xml.rels')).not.toContain(
      'customXml/item1.xml',
    );
    expect(text(result.bytes, '[Content_Types].xml')).not.toContain(
      'itemProps1',
    );
    expect(result.removedParts).toEqual([
      'customXml/item1.xml',
      'customXml/itemProps1.xml',
      'customXml/_rels/item1.xml.rels',
    ]);
  });

  it('drops the comment parts entirely when every comment goes', () => {
    const result = stripInternalComments(buildCommentedDocx(), {
      stripAllComments: true,
    });
    expect(result.removed).toHaveLength(3);
    expect(result.kept).toBe(0);
    expect(text(result.bytes, 'word/comments.xml')).toBeNull();
    expect(text(result.bytes, 'word/people.xml')).toBeNull();
    expect(text(result.bytes, 'word/_rels/document.xml.rels')).not.toMatch(
      /comments|people/,
    );
    expect(text(result.bytes, '[Content_Types].xml')).not.toMatch(
      /comments|people/,
    );
    expect(text(result.bytes, 'word/document.xml')).not.toContain(
      'commentReference',
    );
    expect(text(result.bytes, 'word/document.xml')).toContain(
      'Second paragraph.',
    );
  });

  it('leaves a document without comments alone', () => {
    const plain = new PizZip();
    plain.file('[Content_Types].xml', '<Types/>');
    plain.file(
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>Hi</w:t></w:r></w:p></w:body></w:document>',
    );
    const result = stripInternalComments(
      plain.generate({ type: 'nodebuffer' }) as Buffer,
    );
    expect(result).toMatchObject({ removed: [], kept: 0, removedParts: [] });
    expect(text(result.bytes, 'word/document.xml')).toContain('Hi');
  });
});
