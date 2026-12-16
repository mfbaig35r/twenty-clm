import PizZip from 'pizzip';

import { segmentParagraphs } from 'src/clauses/segment-paragraphs.util';
import { type DocumentParagraph } from 'src/types/document-paragraph';
import { type Segmentation } from 'src/types/segmentation';

const decode = (s: string) =>
  s
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    // Word writes curly quotes and dashes as hex references: &#x2019; is a right single quote.
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCodePoint(parseInt(h, 16)),
    );

/** Body paragraphs in order, with the little structure the XML carries. Deleted (tracked) text is left out. */
const readParagraphs = (bytes: Uint8Array | Buffer): DocumentParagraph[] => {
  const xml = new PizZip(bytes).file('word/document.xml')?.asText() ?? '';
  const body = xml.slice(xml.indexOf('<w:body'), xml.lastIndexOf('</w:body>'));
  const paragraphs: DocumentParagraph[] = [];
  for (const m of body.matchAll(
    /<w:p\b[^>]*>([\s\S]*?)<\/w:p>|<w:p\b[^>]*\/>/g,
  )) {
    const inner = m[1] ?? '';
    const withoutDeleted = inner.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '');
    const text = decode(
      // pandoc writes `<w:br />` with a space; Word writes `<w:br/>`. Both are line breaks.
      [
        ...withoutDeleted.matchAll(
          /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>/g,
        ),
      ]
        .map((t) =>
          t[0].startsWith('<w:t')
            ? t[1]
            : t[0].startsWith('<w:tab')
              ? '\t'
              : '\n',
        )
        .join(''),
    )
      .replace(/[ \t]+/g, ' ')
      .trim();
    const style = inner.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? null;
    const numberingLevel = inner.match(
      /<w:numPr>[\s\S]*?<w:ilvl w:val="(\d+)"/,
    )?.[1];
    const runs = [...withoutDeleted.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)];
    const boldRuns = runs.filter(
      (r) =>
        /<w:b\b(?![^>]*w:val="(?:0|false)")/.test(r[1]) && /<w:t/.test(r[1]),
    ).length;
    const textRuns = runs.filter((r) => /<w:t/.test(r[1])).length;
    paragraphs.push({
      text,
      style,
      numberingLevel:
        numberingLevel === undefined ? null : Number(numberingLevel),
      bold: textRuns > 0 && boldRuns === textRuns,
    });
  }
  return explodePreformatted(paragraphs.filter((p) => p.text.length > 0));
};

/**
 * Pre-2001 EDGAR filings and other typewriter text arrive as one paragraph per <pre> block, hard-wrapped with
 * line breaks. When a document is mostly such blocks, blank lines separate its real paragraphs and wrapped lines
 * are joined back, so the numbering can be read like any other document.
 */
const explodePreformatted = (
  paragraphs: DocumentParagraph[],
): DocumentParagraph[] => {
  const breaks = paragraphs.reduce(
    (n, p) => n + (p.text.match(/\n/g)?.length ?? 0),
    0,
  );
  if (breaks < 8 || breaks < paragraphs.length * 3) return paragraphs;
  return paragraphs.flatMap((p) => {
    if (!p.text.includes('\n')) return [p];
    return p.text
      .split(/\n[ \t]*\n+/)
      .map((block) =>
        block
          .split('\n')
          .map((l) => l.replace(/<PAGE>/g, ' ').trim())
          .filter(Boolean),
      )
      .filter((lines) => lines.length > 0)
      .flatMap((lines) => {
        // A short indented line of its own under a wrapped block is usually a heading; keep it apart.
        const out: string[] = [];
        for (const line of lines) {
          const last = out[out.length - 1];
          const startsItem =
            /^(?:\d+(?:\.\d+)*[.)]?|\([a-z0-9ivx]+\)|[A-Z]\.|ARTICLE|SECTION|Section|Article|Schedule|SCHEDULE|Exhibit|EXHIBIT)\s/.test(
              line,
            ) || /^[A-Z][A-Z\s,&'-]{3,}$/.test(line);
          if (
            last !== undefined &&
            !startsItem &&
            !/^[A-Z][A-Z\s,&'-]{3,}$/.test(last)
          )
            out[out.length - 1] = `${last} ${line}`;
          else out.push(line);
        }
        return out.map((text) => ({
          text,
          style: p.style,
          numberingLevel: null,
          bold: p.bold,
        }));
      });
  });
};

/** Cuts a .docx into clauses: its body paragraphs, with their numbering and styles, through `segmentParagraphs`. */
export const segmentDocx = (bytes: Uint8Array | Buffer): Segmentation =>
  segmentParagraphs(readParagraphs(bytes));
