import PizZip from 'pizzip';

/** Mirrors INTERNAL_COMMENTS_NAMESPACE in strip-internal-comments.util.ts; kept literal so plain node can run this file. */
const INTERNAL_COMMENTS_NAMESPACE = 'urn:twenty-clm:internal-comments';

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';

/**
 * A small .docx with three comments on one paragraph and a tracked insertion:
 * id 0 by "[Internal] Jane" (internal by author), id 1 by "Bob Counterparty" (external),
 * id 2 by "Bob Counterparty" but listed in the add-in's custom XML part (internal by marker).
 */
export const buildCommentedDocx = (): Buffer => {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/><Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"/><Override PartName="/word/commentsIds.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsIds+xml"/><Override PartName="/word/commentsExtensible.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtensible+xml"/><Override PartName="/word/people.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.people+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/><Relationship Id="rId3" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/><Relationship Id="rId4" Type="http://schemas.microsoft.com/office/2016/09/relationships/commentsIds" Target="commentsIds.xml"/><Relationship Id="rId5" Type="http://schemas.microsoft.com/office/2018/08/relationships/commentsExtensible" Target="commentsExtensible.xml"/><Relationship Id="rId6" Type="http://schemas.microsoft.com/office/2011/relationships/people" Target="people.xml"/><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/></Relationships>`,
  );
  const ref = (id: number) =>
    `<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${id}"/></w:r>`;
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body><w:p><w:commentRangeStart w:id="0"/><w:commentRangeStart w:id="1"/><w:r><w:t>Payment is due within </w:t></w:r><w:commentRangeStart w:id="2"/><w:ins w:id="10" w:author="Jane" w:date="2026-12-01T10:00:00Z"><w:r><w:t>45</w:t></w:r></w:ins><w:del w:id="11" w:author="Jane" w:date="2026-12-01T10:00:00Z"><w:r><w:delText>30</w:delText></w:r></w:del><w:r><w:t> days.</w:t></w:r><w:commentRangeEnd w:id="0"/>${ref(0)}<w:commentRangeEnd w:id="1"/>${ref(1)}<w:commentRangeEnd w:id="2"/>${ref(2)}</w:p><w:p><w:r><w:t>Second paragraph.</w:t></w:r></w:p></w:body></w:document>`,
  );
  const comment = (id: number, author: string, paraId: string, text: string) =>
    `<w:comment w:id="${id}" w:author="${author}" w:date="2026-12-01T10:00:00Z" w:initials="X"><w:p w14:paraId="${paraId}"><w:r><w:t>${text}</w:t></w:r></w:p></w:comment>`;
  zip.file(
    'word/comments.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${W}>${comment(0, '[Internal] Jane', '0A000001', 'Our floor is 30, push back.')}${comment(1, 'Bob Counterparty', '0A000002', 'Can we do 60?')}${comment(2, 'Bob Counterparty', '0A000003', 'Internal note typed by Bob but flagged by the add-in')}</w:comments>`,
  );
  zip.file(
    'word/commentsExtended.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w15:commentsEx xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w15:commentEx w15:paraId="0A000001" w15:done="0"/><w15:commentEx w15:paraId="0A000002" w15:done="0"/><w15:commentEx w15:paraId="0A000003" w15:done="0"/></w15:commentsEx>`,
  );
  zip.file(
    'word/commentsIds.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w16cid:commentsIds xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid"><w16cid:commentId w16cid:paraId="0A000001" w16cid:durableId="1F000001"/><w16cid:commentId w16cid:paraId="0A000002" w16cid:durableId="1F000002"/><w16cid:commentId w16cid:paraId="0A000003" w16cid:durableId="1F000003"/></w16cid:commentsIds>`,
  );
  zip.file(
    'word/commentsExtensible.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w16cex:commentsExtensible xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex"><w16cex:commentExtensible w16cex:durableId="1F000001" w16cex:dateUtc="2026-12-01T10:00:00Z"/><w16cex:commentExtensible w16cex:durableId="1F000002" w16cex:dateUtc="2026-12-01T10:00:00Z"/><w16cex:commentExtensible w16cex:durableId="1F000003" w16cex:dateUtc="2026-12-01T10:00:00Z"/></w16cex:commentsExtensible>`,
  );
  zip.file(
    'word/people.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w15:people xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"><w15:person w15:author="[Internal] Jane"/><w15:person w15:author="Bob Counterparty"/></w15:people>`,
  );
  zip.file(
    'customXml/item1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><clm:internalComments xmlns:clm="${INTERNAL_COMMENTS_NAMESPACE}"><clm:comment id="2"/></clm:internalComments>`,
  );
  zip.file(
    'customXml/itemProps1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><ds:datastoreItem ds:itemID="{11111111-2222-4333-8444-555555555555}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${INTERNAL_COMMENTS_NAMESPACE}"/></ds:schemaRefs></ds:datastoreItem>`,
  );
  zip.file(
    'customXml/_rels/item1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`,
  );
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
};
