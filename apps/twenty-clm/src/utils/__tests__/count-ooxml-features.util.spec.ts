import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';

import { buildCommentedDocx } from 'src/utils/__tests__/fixtures/commented-docx.fixture';
import {
  countOoxmlFeatures,
  diffGatedFeatures,
} from 'src/utils/count-ooxml-features.util';
import { stripInternalComments } from 'src/utils/strip-internal-comments.util';

describe('countOoxmlFeatures', () => {
  it('counts the redlining features of the commented fixture', () => {
    const counts = countOoxmlFeatures(buildCommentedDocx());
    expect(counts).toMatchObject({
      paragraphs: 2,
      insertions: 1,
      deletions: 1,
      revisions: 2,
      comments: 3,
      commentAnchors: 3,
      customXmlParts: 1,
      sections: 0,
      tables: 0,
    });
    expect(counts.textChars).toBeGreaterThan(20);
  });

  it('reports what a counterparty export changed, and nothing else', () => {
    const before = countOoxmlFeatures(buildCommentedDocx());
    const after = countOoxmlFeatures(
      stripInternalComments(buildCommentedDocx()).bytes,
    );
    expect(diffGatedFeatures(before, after)).toEqual([
      { feature: 'comments', before: 3, after: 1 },
    ]);
    expect(diffGatedFeatures(before, after, ['comments'])).toEqual([]);
    expect(after.customXmlParts).toBe(0);
  });

  it('ignores the separator notes every writer emits', () => {
    const zip = new PizZip();
    zip.file(
      'word/document.xml',
      '<w:document><w:body><w:p/></w:body></w:document>',
    );
    zip.file(
      'word/footnotes.xml',
      '<w:footnotes><w:footnote w:type="separator" w:id="-1"/><w:footnote w:type="continuationSeparator" w:id="0"/><w:footnote w:id="1"><w:p/></w:footnote></w:footnotes>',
    );
    zip.file(
      'word/endnotes.xml',
      '<w:endnotes><w:endnote w:type="separator" w:id="-1"/><w:endnote w:type="continuationSeparator" w:id="0"/></w:endnotes>',
    );
    expect(
      countOoxmlFeatures(zip.generate({ type: 'nodebuffer' }) as Buffer),
    ).toMatchObject({ footnotes: 1, endnotes: 0 });
  });
});
