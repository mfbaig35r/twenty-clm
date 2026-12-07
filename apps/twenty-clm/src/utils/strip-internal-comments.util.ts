import PizZip from 'pizzip';

/** Namespace of the custom XML part the Word add-in writes to mark comments as internal. */
export const INTERNAL_COMMENTS_NAMESPACE = 'urn:twenty-clm:internal-comments';
/** Comments whose author starts with this are internal even without the custom XML part. */
export const DEFAULT_INTERNAL_AUTHOR_PREFIX = '[Internal]';

export type StripOptions = {
  authorPrefix?: string;
  stripAllComments?: boolean;
};

export type StripResult = {
  bytes: Buffer;
  removed: { id: string; author: string }[];
  kept: number;
  removedParts: string[];
};

const COMMENT_PARTS = [
  'word/comments.xml',
  'word/commentsExtended.xml',
  'word/commentsIds.xml',
  'word/commentsExtensible.xml',
  'word/people.xml',
];
const BODY_PARTS =
  /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;

const attr = (tag: string, name: string): string | null =>
  tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null;

const listComments = (
  commentsXml: string,
): { id: string; author: string; xml: string; paraIds: string[] }[] =>
  [...commentsXml.matchAll(/<w:comment\b[^>]*>[\s\S]*?<\/w:comment>/g)].map(
    (m) => ({
      id: attr(m[0], 'w:id') ?? '',
      author: attr(m[0], 'w:author') ?? '',
      xml: m[0],
      paraIds: [...m[0].matchAll(/\bw14:paraId="([^"]+)"/g)].map((p) => p[1]),
    }),
  );

/** Ids listed by the add-in's custom XML part, if the document carries one. */
const internalIdsFromCustomXml = (
  zip: PizZip,
): { ids: Set<string>; parts: string[] } => {
  const ids = new Set<string>();
  const parts: string[] = [];
  for (const name of Object.keys(zip.files)) {
    if (!/^customXml\/item\d+\.xml$/.test(name)) continue;
    const xml = zip.file(name)?.asText() ?? '';
    if (!xml.includes(INTERNAL_COMMENTS_NAMESPACE)) continue;
    parts.push(name);
    for (const m of xml.matchAll(/<(?:[\w.-]+:)?comment\b[^>]*\bid="([^"]+)"/g))
      ids.add(m[1]);
  }
  return { ids, parts };
};

const removeMarkers = (xml: string, ids: string[]): string => {
  let out = xml;
  for (const id of ids) {
    out = out
      .replace(
        new RegExp(`<w:commentRangeStart\\b[^>]*\\bw:id="${id}"[^>]*/>`, 'g'),
        '',
      )
      .replace(
        new RegExp(`<w:commentRangeEnd\\b[^>]*\\bw:id="${id}"[^>]*/>`, 'g'),
        '',
      )
      .replace(
        new RegExp(
          `<w:r\\b(?:(?!<\\/w:r>)[\\s\\S])*?<w:commentReference\\b[^>]*\\bw:id="${id}"[^>]*/>(?:(?!<\\/w:r>)[\\s\\S])*?<\\/w:r>`,
          'g',
        ),
        '',
      );
  }
  return out;
};

const dropRelationships = (
  zip: PizZip,
  relsPath: string,
  predicate: (relationship: string) => boolean,
) => {
  const rels = zip.file(relsPath)?.asText();
  if (!rels) return;
  zip.file(
    relsPath,
    rels.replace(/<Relationship\b[^>]*\/>/g, (r) => (predicate(r) ? '' : r)),
  );
};

const dropContentTypes = (zip: PizZip, partNames: string[]) => {
  const ct = zip.file('[Content_Types].xml')?.asText();
  if (!ct) return;
  zip.file(
    '[Content_Types].xml',
    ct.replace(/<Override\b[^>]*\/>/g, (o) =>
      partNames.some((p) => o.includes(`PartName="/${p}"`)) ? '' : o,
    ),
  );
};

/**
 * RED-5. Removes internal comments from a .docx before it leaves the house: those whose author carries the
 * internal prefix, those the add-in listed in its custom XML part, or all of them on request. The custom XML
 * part itself always goes. Tracked changes are untouched: they are the redline the counterparty must see.
 * Works on the package directly, so formatting, numbering and the rest of the document are byte-identical.
 */
export const stripInternalComments = (
  input: Uint8Array | Buffer,
  options: StripOptions = {},
): StripResult => {
  const zip = new PizZip(input);
  const prefix = (options.authorPrefix ?? DEFAULT_INTERNAL_AUTHOR_PREFIX)
    .trim()
    .toLowerCase();
  const marked = internalIdsFromCustomXml(zip);
  const removedParts: string[] = [];

  const commentsXml = zip.file('word/comments.xml')?.asText() ?? '';
  const comments = listComments(commentsXml);
  const toRemove = comments.filter(
    (c) =>
      options.stripAllComments ||
      marked.ids.has(c.id) ||
      (prefix !== '' && c.author.trim().toLowerCase().startsWith(prefix)),
  );
  const removeIds = toRemove.map((c) => c.id);
  const removeParaIds = new Set(toRemove.flatMap((c) => c.paraIds));

  if (removeIds.length > 0) {
    for (const name of Object.keys(zip.files).filter((n) =>
      BODY_PARTS.test(n),
    )) {
      zip.file(name, removeMarkers(zip.file(name)?.asText() ?? '', removeIds));
    }
    if (toRemove.length === comments.length) {
      for (const part of COMMENT_PARTS) {
        if (zip.file(part)) {
          zip.remove(part);
          removedParts.push(part);
        }
      }
      dropRelationships(zip, 'word/_rels/document.xml.rels', (r) =>
        /\/relationships\/(comments|commentsExtended|commentsIds|commentsExtensible|people)"/.test(
          r,
        ),
      );
      dropContentTypes(zip, COMMENT_PARTS);
    } else {
      let remaining = commentsXml;
      for (const c of toRemove) remaining = remaining.replace(c.xml, '');
      zip.file('word/comments.xml', remaining);
      const extended = zip.file('word/commentsExtended.xml')?.asText();
      if (extended)
        zip.file(
          'word/commentsExtended.xml',
          extended.replace(/<w15:commentEx\b[^>]*\/>/g, (e) =>
            removeParaIds.has(attr(e, 'w15:paraId') ?? '') ? '' : e,
          ),
        );
      const idsXml = zip.file('word/commentsIds.xml')?.asText();
      const removeDurable = new Set<string>();
      if (idsXml) {
        zip.file(
          'word/commentsIds.xml',
          idsXml.replace(/<w16cid:commentId\b[^>]*\/>/g, (e) => {
            if (!removeParaIds.has(attr(e, 'w16cid:paraId') ?? '')) return e;
            const durable = attr(e, 'w16cid:durableId');
            if (durable) removeDurable.add(durable);
            return '';
          }),
        );
      }
      const extensible = zip.file('word/commentsExtensible.xml')?.asText();
      if (extensible)
        zip.file(
          'word/commentsExtensible.xml',
          extensible.replace(/<w16cex:commentExtensible\b[^>]*\/>/g, (e) =>
            removeDurable.has(attr(e, 'w16cex:durableId') ?? '') ? '' : e,
          ),
        );
    }
  }

  for (const part of marked.parts) {
    const n = part.match(/item(\d+)\.xml$/)?.[1];
    for (const p of [
      part,
      `customXml/itemProps${n}.xml`,
      `customXml/_rels/item${n}.xml.rels`,
    ]) {
      if (zip.file(p)) {
        zip.remove(p);
        removedParts.push(p);
      }
    }
    dropRelationships(zip, 'word/_rels/document.xml.rels', (r) =>
      r.includes(`Target="../customXml/item${n}.xml"`),
    );
    dropContentTypes(zip, [`customXml/itemProps${n}.xml`]);
  }

  return {
    bytes: zip.generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    }) as Buffer,
    removed: toRemove.map(({ id, author }) => ({ id, author })),
    kept: comments.length - toRemove.length,
    removedParts,
  };
};
