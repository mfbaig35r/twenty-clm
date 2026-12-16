import { type DocumentParagraph } from 'src/types/document-paragraph';
import { type PdfTextItem } from 'src/types/pdf-text-item';

type Line = {
  text: string;
  x: number;
  right: number;
  y: number;
  size: number;
  page: number;
};

// A line that opens a clause: "1.", "2.1", "(a)", "(iv)", "A.", "ARTICLE 3", "Section 4.2".
const OPENS_CLAUSE =
  /^(?:(?:ARTICLE|Article|SECTION|Section|SCHEDULE|Schedule|EXHIBIT|Exhibit)\s+[\dIVXLC]|\d+(?:\.\d+)*[.)]?\s|\([a-z0-9ivx]{1,4}\)\s|[A-Z]\.\s)/;
const SHOUTED = /^[A-Z0-9][A-Z0-9\s,&'’.():;-]{2,}$/;
// Control characters some PDFs draw bullets and ligatures with; Postgres refuses the null byte in any text field.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const ENDS_SENTENCE = /[.:;!?]["”’)]?$/;
// "ARTICLE 5" on a line of its own, its title on the next.
const BARE_ARTICLE =
  /^(?:ARTICLE|Article|SECTION|Section|PART|Part)\s+[\dIVXLCl]+[.:]?$/;

const median = (values: number[]): number => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const isHeading = (line: Line) =>
  line.text.length <= 90 && SHOUTED.test(line.text);

/** Items into lines, top to bottom: one line per baseline, words spaced where the gap says so. */
const linesOf = (items: PdfTextItem[], page: number): Line[] => {
  const visible = items
    .filter((i) => i.str.length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  let current: (Line & { items: PdfTextItem[] }) | null = null;
  for (const item of visible) {
    const size: number = item.height || current?.size || 10;
    if (current && Math.abs(item.y - current.y) <= size * 0.5) {
      current.items.push(item);
      continue;
    }
    if (current) lines.push(finish(current));
    current = {
      text: '',
      x: 0,
      right: 0,
      y: item.y,
      size,
      page,
      items: [item],
    };
  }
  if (current) lines.push(finish(current));
  return lines.filter((l) => l.text.length > 0);
};

const finish = (line: Line & { items: PdfTextItem[] }): Line => {
  const items = [...line.items].sort((a, b) => a.x - b.x);
  let text = '';
  let end = -Infinity;
  for (const item of items) {
    const gap = item.x - end;
    if (
      text &&
      gap > line.size * 0.15 &&
      !/\s$/.test(text) &&
      !/^\s/.test(item.str)
    )
      text += ' ';
    text += item.str;
    end = Math.max(end, item.x + item.width);
  }
  const sized = items.filter((i) => i.height > 0).map((i) => i.height);
  return {
    text: text.replace(CONTROL, '').replace(/\s+/g, ' ').trim(),
    x: items[0].x,
    right: end,
    y: line.y,
    size: sized.length ? Math.max(...sized) : line.size,
    page: line.page,
  };
};

/**
 * Running headers and footers: a line near the top or bottom of the page that recurs, numbers aside, on at least
 * half the pages of a document of two or more.
 */
const furnitureKeys = (pages: Line[][]): Set<string> => {
  const keyOf = (l: Line) => l.text.toLowerCase().replace(/\d+/g, '#');
  const counts = new Map<string, number>();
  for (const lines of pages) {
    const edges = new Set(
      [...lines.slice(0, 2), ...lines.slice(-2)].map(keyOf),
    );
    for (const key of edges) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const needed = Math.max(2, Math.ceil(pages.length / 2));
  return new Set(
    [...counts].filter(([, n]) => n >= needed).map(([key]) => key),
  );
};

const join = (left: string, right: string) =>
  /[a-z]-$/.test(left) && /^[a-z]/.test(right)
    ? `${left.slice(0, -1)}${right}`
    : `${left} ${right}`;

/**
 * Rebuilds a PDF's paragraphs from its positioned text, page by page: lines from baselines, running headers and
 * footers dropped, a new paragraph where the vertical gap widens, the indent changes, a line opens a clause or
 * follows a heading, or the line before ended short on a full stop. A paragraph may run on across a page break.
 * Hyphens at line ends are joined back when the word continues in lower case.
 */
export const paragraphsFromPdfPages = (
  pages: PdfTextItem[][],
): DocumentParagraph[] => {
  const pageLines = pages.map((items, page) => linesOf(items, page));
  const furniture = pages.length >= 2 ? furnitureKeys(pageLines) : new Set();
  const lines = pageLines
    .flat()
    .filter((l) => !furniture.has(l.text.toLowerCase().replace(/\d+/g, '#')));
  if (!lines.length) return [];

  const leftMargin = median(lines.map((l) => Math.round(l.x)));
  const rightEdge = median(
    lines.filter((l) => l.text.length > 40).map((l) => l.right),
  );
  // The usual distance between baselines; a paragraph break is a wider gap.
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i += 1)
    if (lines[i].page === lines[i - 1].page)
      gaps.push(lines[i - 1].y - lines[i].y);
  const spacing = median(gaps.filter((gap) => gap > 0));

  const paragraphs: string[] = [];
  let previous: Line | null = null;
  for (const line of lines) {
    // Short of the right margin; with no long line to measure the margin by, every line counts as short.
    const previousShort =
      previous !== null &&
      (rightEdge === 0 || previous.right < rightEdge - line.size * 4);
    // A number at the start of a wrapped line ("(36) months", "30 days") opens nothing unless the line before
    // finished: on a full stop, or short of the right margin.
    const previousFinished =
      previous !== null && (ENDS_SENTENCE.test(previous.text) || previousShort);
    const titlesArticle =
      previous !== null && BARE_ARTICLE.test(previous.text) && isHeading(line);
    const breaksHere =
      previous === null ||
      (OPENS_CLAUSE.test(line.text) && previousFinished) ||
      isHeading(line) ||
      isHeading(previous) ||
      (line.page === previous.page &&
        spacing > 0 &&
        previous.y - line.y > spacing * 1.35) ||
      (Math.abs(line.x - previous.x) > line.size * 1.2 &&
        line.x > leftMargin + line.size) ||
      (ENDS_SENTENCE.test(previous.text) && previousShort);
    const startsNew = breaksHere && !titlesArticle;
    if (startsNew) paragraphs.push(line.text);
    else
      paragraphs[paragraphs.length - 1] = join(
        paragraphs[paragraphs.length - 1],
        line.text,
      );
    previous = line;
  }
  return paragraphs.map((text) => ({
    text,
    style: null,
    numberingLevel: null,
    bold: false,
  }));
};
