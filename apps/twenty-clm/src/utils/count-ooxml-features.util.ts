import PizZip from 'pizzip';

/**
 * The things a redlining round trip must not lose, counted straight off the OOXML package.
 * Used by the fidelity harness (S4) and small enough to read in one sitting.
 */
export type OoxmlFeatureCounts = {
  paragraphs: number;
  textChars: number;
  insertions: number;
  deletions: number;
  moves: number;
  formattingChanges: number;
  revisions: number;
  comments: number;
  commentAnchors: number;
  numberingAbstracts: number;
  numberingInstances: number;
  sections: number;
  tables: number;
  footnotes: number;
  endnotes: number;
  headersFooters: number;
  fields: number;
  bookmarks: number;
  images: number;
  styles: number;
  customXmlParts: number;
};

const count = (xml: string, pattern: RegExp): number =>
  (xml.match(pattern) ?? []).length;
/** Real notes only: Word and OnlyOffice both keep two separator notes that carry no content. */
const countNotes = (xml: string, tag: 'footnote' | 'endnote'): number =>
  (xml.match(new RegExp(`<w:${tag}\\b[^>]*>`, 'g')) ?? []).filter(
    (open) => !/w:type="(separator|continuationSeparator)"/.test(open),
  ).length;
const part = (zip: PizZip, name: string): string =>
  zip.file(name)?.asText() ?? '';

/** Story parts: the body plus headers, footers, notes. Revisions and comment anchors can live in any of them. */
const storyParts = (zip: PizZip): string =>
  Object.keys(zip.files)
    .filter((n) =>
      /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n),
    )
    .map((n) => part(zip, n))
    .join('\n');

export const countOoxmlFeatures = (
  bytes: Uint8Array | Buffer,
): OoxmlFeatureCounts => {
  const zip = new PizZip(bytes);
  const body = part(zip, 'word/document.xml');
  const stories = storyParts(zip);
  const numbering = part(zip, 'word/numbering.xml');
  const insertions = count(stories, /<w:ins\b/g);
  const deletions = count(stories, /<w:del\b/g);
  const moves = count(stories, /<w:move(From|To)\b/g);
  const formattingChanges = count(
    stories,
    /<w:(rPr|pPr|sectPr|tblPr|trPr|tcPr)Change\b/g,
  );
  return {
    paragraphs: count(body, /<w:p\b/g),
    textChars: body.replace(/<[^>]+>/g, '').length,
    insertions,
    deletions,
    moves,
    formattingChanges,
    revisions: insertions + deletions + moves + formattingChanges,
    comments: count(part(zip, 'word/comments.xml'), /<w:comment\b/g),
    commentAnchors: count(stories, /<w:commentReference\b/g),
    numberingAbstracts: count(numbering, /<w:abstractNum\b/g),
    numberingInstances: count(numbering, /<w:num\b(?!Pr|Id|Fmt)/g),
    sections: count(body, /<w:sectPr\b/g),
    tables: count(
      stories,
      /<w:tbl\b(?!Pr|Grid|Look|W|Ind|Borders|Style|Layout|CellMar|Cell)/g,
    ),
    footnotes: countNotes(part(zip, 'word/footnotes.xml'), 'footnote'),
    endnotes: countNotes(part(zip, 'word/endnotes.xml'), 'endnote'),
    headersFooters: Object.keys(zip.files).filter((n) =>
      /^word\/(header|footer)\d*\.xml$/.test(n),
    ).length,
    fields:
      count(stories, /<w:fldChar\b[^>]*w:fldCharType="begin"/g) +
      count(stories, /<w:fldSimple\b/g),
    bookmarks: count(stories, /<w:bookmarkStart\b/g),
    images: count(stories, /<w:drawing\b/g) + count(stories, /<w:pict\b/g),
    styles: count(part(zip, 'word/styles.xml'), /<w:style\b(?!s)/g),
    customXmlParts: Object.keys(zip.files).filter((n) =>
      /^customXml\/item\d+\.xml$/.test(n),
    ).length,
  };
};

/** The counts a round trip must keep exactly for the add-in path to pass. */
export const GATED_FEATURES = [
  'revisions',
  'insertions',
  'deletions',
  'comments',
  'numberingAbstracts',
  'numberingInstances',
  'sections',
  'tables',
  'footnotes',
  'endnotes',
  'fields',
  'bookmarks',
  'images',
] as const satisfies readonly (keyof OoxmlFeatureCounts)[];

export type FeatureDelta = {
  feature: keyof OoxmlFeatureCounts;
  before: number;
  after: number;
};

/** Which gated features changed between two documents. Empty means the round trip kept everything. */
export const diffGatedFeatures = (
  before: OoxmlFeatureCounts,
  after: OoxmlFeatureCounts,
  ignore: readonly (keyof OoxmlFeatureCounts)[] = [],
): FeatureDelta[] =>
  GATED_FEATURES.filter(
    (f) => !ignore.includes(f) && before[f] !== after[f],
  ).map((feature) => ({
    feature,
    before: before[feature],
    after: after[feature],
  }));
