import { type DocumentParagraph } from 'src/types/document-paragraph';

// A line that opens a clause: "1.", "2.1", "(a)", "ARTICLE 3", "Section 4.2".
const OPENS_CLAUSE =
  /^(?:(?:ARTICLE|Article|SECTION|Section|SCHEDULE|Schedule|EXHIBIT|Exhibit)\s+[\dIVXLC]|\d+(?:\.\d+)*[.)]?\s|\([a-z0-9ivx]{1,4}\)\s|[A-Z]\.\s)/;
const ENDS_SENTENCE = /[.:;!?]["”’)]?$/;
const SHOUTED = /^[A-Z0-9][A-Z0-9\s,&'’.():;-]{2,}$/;
// A heading is a short line in capitals; a long one is a wrapped legend or recital set in capitals.
const isHeading = (line: string) => line.length <= 60 && SHOUTED.test(line);
const PAGE_NUMBER = /^(?:page\s+)?-?\s*\d{1,3}\s*-?(?:\s+of\s+\d{1,3})?$/i;

const join = (left: string, right: string) =>
  /[a-z]-$/.test(left) && /^[a-z]/.test(right)
    ? `${left.slice(0, -1)}${right}`
    : `${left} ${right}`;

/**
 * Paragraphs from plain text with hard-wrapped lines, as OCR writes a page: a blank line or a page break ends a
 * paragraph, so does a short heading in capitals (a long all-capital line is a wrapped legend and runs on), and a line that opens a clause starts one when the line before it
 * finished a sentence. Wrapped lines are joined, hyphenated words rejoined, bare page numbers dropped.
 */
export const paragraphsFromText = (text: string): DocumentParagraph[] => {
  const paragraphs: string[] = [];
  for (const block of text.split(/\f|\n[ \t]*\n/)) {
    const lines = block
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l && !PAGE_NUMBER.test(l));
    let current: string | null = null;
    let previous = '';
    for (const line of lines) {
      const startsNew =
        current === null ||
        isHeading(line) ||
        isHeading(previous) ||
        (OPENS_CLAUSE.test(line) && ENDS_SENTENCE.test(previous));
      if (startsNew) {
        if (current !== null) paragraphs.push(current);
        current = line;
      } else current = join(current as string, line);
      previous = line;
    }
    if (current !== null) paragraphs.push(current);
  }
  return paragraphs.map((t) => ({
    text: t,
    style: null,
    numberingLevel: null,
    bold: false,
  }));
};
