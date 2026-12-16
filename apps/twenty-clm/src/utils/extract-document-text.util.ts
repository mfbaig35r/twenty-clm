import PizZip from 'pizzip';

import { readPdfParagraphs } from 'src/clauses/read-pdf-paragraphs.util';

export const EXTRACTED_TEXT_LIMIT = 100_000;

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const WORD_PARTS =
  /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;

const docxToText = (bytes: Uint8Array | Buffer): string => {
  const zip = new PizZip(bytes);
  const parts = Object.keys(zip.files)
    .filter((name) => WORD_PARTS.test(name))
    .sort((a, b) =>
      a === 'word/document.xml'
        ? -1
        : b === 'word/document.xml'
          ? 1
          : a.localeCompare(b),
    );
  return parts
    .map((part) => zip.file(part)?.asText() ?? '')
    .join('\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

/**
 * Plain text for workspace search and the model passes. Word documents, PDFs with a text layer and text files are
 * handled; anything else (images, a scanned PDF) yields an empty string. Capped so the search vector stays within
 * limits.
 */
export const extractDocumentText = async (
  bytes: Uint8Array | Buffer,
  contentType: string,
  fileName: string,
): Promise<string> => {
  const lower = fileName.toLowerCase();
  let text = '';
  try {
    if (contentType === DOCX || lower.endsWith('.docx'))
      text = docxToText(bytes);
    else if (contentType === 'application/pdf' || lower.endsWith('.pdf'))
      text = (await readPdfParagraphs(bytes)).map((p) => p.text).join('\n');
    else if (contentType.startsWith('text/') || /\.(txt|md|csv)$/.test(lower))
      text = Buffer.from(bytes).toString('utf8');
  } catch {
    text = '';
  }
  return text.length > EXTRACTED_TEXT_LIMIT
    ? text.slice(0, EXTRACTED_TEXT_LIMIT)
    : text;
};
