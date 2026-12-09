import { createHash } from 'node:crypto';
import PizZip from 'pizzip';

import { classifyClause } from 'src/clauses/classify-clause.util';
import { type ClauseType } from 'src/clauses/clause-types';

export type SegmentedClause = {
  ordinal: number;
  level: number;
  clausePath: string;
  number: string | null;
  heading: string | null;
  text: string;
  charStart: number;
  charEnd: number;
  sha256: string;
  clauseType: ClauseType;
};

export type Segmentation = {
  clauses: SegmentedClause[];
  /** The body paragraphs joined with newlines; clause offsets index into this. */
  plainText: string;
  /** Words accounted for by the clauses divided by words in the text. 1 when nothing was dropped. */
  coverage: number;
  /** True when no structure was found and the document was cut into blocks instead. */
  fallback: boolean;
};

type Paragraph = {
  text: string;
  style: string | null;
  numberingLevel: number | null;
  bold: boolean;
};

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
export const readParagraphs = (bytes: Uint8Array | Buffer): Paragraph[] => {
  const xml = new PizZip(bytes).file('word/document.xml')?.asText() ?? '';
  const body = xml.slice(xml.indexOf('<w:body'), xml.lastIndexOf('</w:body>'));
  const paragraphs: Paragraph[] = [];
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
const explodePreformatted = (paragraphs: Paragraph[]): Paragraph[] => {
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

// "1. Term", "2.1 Renewal", "(a)" handled below; also "1.LEASE" where the typist left no space after the number.
const NUMBERED =
  /^(?:(Article|ARTICLE|Section|SECTION|Clause|CLAUSE|Schedule|SCHEDULE|Exhibit|EXHIBIT|Annex|ANNEX|Part|PART)\s+)?((?:\d+|[IVXLC]+)(?:\.\d+)*)([.):]?)(?=\s|$|(?<=[.)])[A-Z("“])\s*(.*)$/s;
const LETTERED = /^\(([a-z]|[ivxlc]+|\d+|[A-Z])\)\s+(.*)$/s;
const PAGE_FURNITURE =
  /^<PAGE>|^microsoft word - |^(certain |\[\*+\]\s*)?(confidential |identified )?(information|portions?)\b.{0,120}\b(omitted|excluded|redacted)\b.{0,200}$|^confidential treatment requested\.?$|^confidential information redacted\.?$|\.(docx?|pdf|htm|html)$|^(exhibit|ex-)\s*\d+(\.\d+)*[a-z]?$|^ex-\d+(\.\d+)*\s+\d+\s+\S+\.(htm|html|txt)\b.*$|^page \d+( of \d+)?$|^-\s*\d+\s*-$|^\d{1,3}$|^\[?\s*(signature pages? follows?|remainder of (this )?page (is )?intentionally left blank)\.?\s*\]?$/i;
const SCHEDULE_HEADING = /^(schedule|exhibit|annex|appendix|attachment)\b/i;
const WITNESS = /^IN WITNESS WHEREOF\b/i;
const HEADING_MAX = 90;
/** How far ahead of the expected next number a top-level clause may jump before it is read as a page number. */
const SEQUENCE_SLACK = 20;

type Kind = 'number' | 'letter' | 'style' | 'caps' | 'witness';
type Marker = {
  level: number;
  number: string | null;
  rest: string;
  kind: Kind;
};

/** Does this paragraph open a clause, and at what depth? */
const marker = (
  p: Paragraph,
  openLevel: number,
  openKind: Kind | null,
  nextTop: number,
): Marker | null => {
  if (WITNESS.test(p.text))
    return { level: 1, number: null, rest: p.text, kind: 'witness' };
  const n = p.text.match(NUMBERED);
  if (n && (n[1] || /^\d/.test(n[2]) || /^[IVXLC]+$/.test(n[2]))) {
    const [, prefix, number, punctuation, restRaw] = n;
    const rest = restRaw.trim();
    const digits = number.split('.');
    const level = prefix ? 1 : digits.length;
    // "Section 9.3 of the Original Agreement is hereby amended", "Section 9.2 (including the sub-sections) of": references, not headings
    const startsLikeBody =
      /^[a-z]/.test(rest) ||
      /^\([a-z]/.test(rest) ||
      (Boolean(prefix) &&
        /^[^.:\n]{0,80}\b(of|in|to) the\b/.test(rest) &&
        !/^[A-Z][A-Za-z ]{0,40}[.:]/.test(rest));
    const bareInteger = !prefix && digits.length === 1 && !punctuation; // "100 Dollars", "2024 Annual Plan"
    const roman = /^[IVXLC]+$/.test(number) && !prefix && !punctuation;
    if (startsLikeBody || bareInteger || roman) return null;
    if (level === 1 && !prefix && Number(digits[0]) > 200) return null; // a year or an amount, not a number
    // A top-level number far ahead of the sequence ("183." after clause 9) is a page number with its period, not
    // a clause; one with nothing after it is a clause only when it is the next number or thereabouts.
    if (level === 1 && !prefix && nextTop > 1) {
      const n = Number(digits[0]);
      if (n > nextTop + SEQUENCE_SLACK) return null;
      if (!rest && Math.abs(n - nextTop) > 2) return null;
    }
    return {
      level,
      number: prefix ? `${prefix} ${number}` : number,
      rest,
      kind: 'number',
    };
  }
  const l = p.text.match(LETTERED);
  // (a), (b), (c) run as siblings under the numbered clause that opened them.
  if (l)
    return {
      level: openKind === 'letter' ? openLevel : Math.max(2, openLevel + 1),
      number: `(${l[1]})`,
      rest: l[2].trim(),
      kind: 'letter',
    };
  const styleLevel = p.style?.match(/^Heading(\d)/i)?.[1];
  if (styleLevel)
    return {
      level: Number(styleLevel),
      number: null,
      rest: p.text,
      kind: 'style',
    };
  if (p.style === 'Title')
    return { level: 1, number: null, rest: p.text, kind: 'style' };
  const short =
    p.text.length <= HEADING_MAX &&
    !/[.;:]$/.test(p.text) &&
    p.text.split(/\s+/).length <= 12;
  const caps = p.text === p.text.toUpperCase() && /[A-Z]{3,}/.test(p.text);
  // Inside the signature block, party names in capitals are signatories, not clauses. Only a schedule heading ends it.
  if (openKind === 'witness' && !SCHEDULE_HEADING.test(p.text)) return null;
  if (short && (caps || p.bold))
    return { level: 1, number: null, rest: p.text, kind: 'caps' };
  return null;
};

/** "Term. This Agreement commences..." → heading "Term", body "This Agreement commences...". */
const MINOR = new Set([
  'of',
  'and',
  'the',
  'to',
  'for',
  'in',
  'a',
  'an',
  'or',
  'on',
  'by',
  'with',
  'at',
  'from',
  'as',
  'into',
]);
/** Headings are set in capitals or Title Case, or are very short. "Invoices are payable within thirty days" is a sentence. */
const looksLikeHeading = (s: string): boolean => {
  const text = s.replace(/[.:]$/, '').trim();
  if (!text || text.length > HEADING_MAX) return false;
  const wordsIn = text.split(/\s+/);
  if (wordsIn.length > 10) return false;
  if (wordsIn.length <= 3) return /^[A-Z"“(]/.test(text);
  if (text === text.toUpperCase()) return true;
  const significant = wordsIn.filter(
    (w) => w.length > 3 && !MINOR.has(w.toLowerCase()),
  );
  const capitalised = significant.filter((w) => /^[A-Z"“(]/.test(w));
  return (
    significant.length === 0 || capitalised.length / significant.length >= 0.7
  );
};

const splitInlineHeading = (
  rest: string,
): { heading: string | null; body: string } => {
  const m = rest.match(
    /^([A-Z][A-Za-z0-9'’&,;/()\- ]{1,70}?)[.:]\s+(?=[A-Z("“])(.*)$/s,
  );
  if (m && looksLikeHeading(m[1]))
    return { heading: m[1].trim(), body: m[2].trim() };
  // "Amendments." or "Pricing and Payment" standing alone, with or without a full stop.
  if (/^[^.;:]{1,90}\.?$/.test(rest) && looksLikeHeading(rest))
    return { heading: rest.replace(/\.$/, ''), body: '' };
  return { heading: null, body: rest };
};

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Cuts a .docx into clauses from its own numbering, heading styles and short emphatic lines. Deterministic,
 * lossless: every body paragraph lands in exactly one clause, and the result reports its own coverage.
 */
export const segmentDocx = (bytes: Uint8Array | Buffer): Segmentation => {
  const paragraphs = readParagraphs(bytes);
  const plainText = paragraphs.map((p) => p.text).join('\n');
  type Open = {
    level: number;
    number: string | null;
    heading: string | null;
    parts: string[];
    charStart: number;
    pathParts: string[];
    kind: Kind;
  };
  const clauses: Open[] = [];
  const stack: Open[] = [];
  const counters: number[] = [];
  let offset = 0;
  let structured = 0;
  let numberingStarted = false;
  let nextTop = 1;
  let skippedWords = 0;

  const open = (m: Marker, charStart: number) => {
    while (stack.length && stack[stack.length - 1].level >= m.level)
      stack.pop();
    counters.length = m.level;
    counters[m.level - 1] = (counters[m.level - 1] ?? 0) + 1;
    if (m.kind === 'number' && m.number && /^\d/.test(m.number))
      numberingStarted = true;
    const own =
      m.number && /^\d+(\.\d+)*$/.test(m.number) ? m.number.split('.') : null;
    // Front matter (title, preamble) before the numbering starts lives under 0, so it never collides with clause 1.
    const parent = stack[stack.length - 1];
    let pathParts: string[];
    if (own && own.length === m.level) {
      pathParts = own;
      if (m.level === 1) nextTop = Number(own[0]) + 1;
    } else if (m.level === 1 && !numberingStarted)
      pathParts = ['0', ...(counters[0] > 1 ? [String(counters[0] - 1)] : [])];
    else if (m.level === 1) pathParts = [String(nextTop++)];
    else
      pathParts = [
        ...(parent?.pathParts ?? []),
        String(m.number?.replace(/[()]/g, '') ?? counters[m.level - 1]),
      ];
    const { heading, body } =
      m.kind === 'number' || m.kind === 'letter'
        ? splitInlineHeading(m.rest)
        : m.kind === 'witness'
          ? { heading: 'Signatures', body: m.rest }
          : { heading: m.rest, body: '' };
    const clause: Open = {
      level: m.level,
      number: m.number,
      heading,
      parts: body ? [body] : [],
      charStart,
      pathParts,
      kind: m.kind,
    };
    clauses.push(clause);
    stack.push(clause);
    structured += 1;
  };

  for (const p of paragraphs) {
    if (PAGE_FURNITURE.test(p.text)) {
      skippedWords += words(p.text);
      offset += p.text.length + 1;
      continue;
    }
    const top = stack[stack.length - 1];
    const m = marker(p, top?.level ?? 0, top?.kind ?? null, nextTop);
    if (m) open(m, offset);
    else if (clauses.length === 0) {
      clauses.push({
        level: 1,
        number: null,
        heading: 'Preamble',
        parts: [p.text],
        charStart: offset,
        pathParts: ['0'],
        kind: 'caps',
      });
      stack.push(clauses[0]);
    } else {
      clauses[clauses.length - 1].parts.push(p.text);
    }
    offset += p.text.length + 1;
  }

  // No structure at all: cut into blocks of roughly 1,500 characters so search and citation still work.
  const fallback = structured < 2 && plainText.length > 3000;
  const final: SegmentedClause[] = [];
  if (fallback) {
    let start = 0,
      ordinal = 0,
      buf: string[] = [],
      bufStart = 0;
    const flush = () => {
      if (!buf.length) return;
      const text = buf.join('\n');
      final.push(
        make(ordinal++, 1, String(ordinal), null, null, text, bufStart),
      );
      buf = [];
    };
    for (const p of paragraphs) {
      if (!buf.length) bufStart = start;
      buf.push(p.text);
      start += p.text.length + 1;
      if (buf.join('\n').length >= 1500) flush();
    }
    flush();
  } else {
    // A number with no heading and no body (a page number that slipped past the furniture rule, a stray "12.")
    // is not a clause; dropping it loses no words, and the paths of the real clauses are unchanged.
    let ordinal = 0;
    for (const c of clauses) {
      const text = c.parts.filter(Boolean).join('\n');
      if (!c.heading && !text) continue;
      const full = c.heading
        ? text
          ? `${c.heading}\n${text}`
          : c.heading
        : text;
      final.push(
        make(
          ordinal++,
          c.level,
          c.pathParts.join('.'),
          c.number,
          c.heading,
          full,
          c.charStart,
        ),
      );
    }
  }
  // Coverage counts the words of every paragraph that landed in a clause against every word in the text.
  // Number tokens are kept in the text and dropped from clause bodies by design, so count assigned paragraphs, not clause bodies.
  const total = words(plainText);
  // A sub-clause with no heading of its own, "(b) ...", belongs to the clause above it: it takes that clause's type.
  for (const c of final) {
    if (c.clauseType !== 'OTHER' || c.heading || c.level <= 1) continue;
    const ancestors = final.filter(
      (a) =>
        a.ordinal < c.ordinal &&
        a.level < c.level &&
        c.clausePath.startsWith(`${a.clausePath}.`),
    );
    const parent = [...ancestors]
      .reverse()
      .find((a) => a.clauseType !== 'OTHER');
    if (parent) c.clauseType = parent.clauseType;
  }
  const covered = fallback
    ? final.reduce((n, c) => n + words(c.text), 0)
    : total - skippedWords;
  return {
    clauses: final,
    plainText,
    coverage: total ? Math.min(1, covered / total) : 1,
    fallback,
  };
};

const make = (
  ordinal: number,
  level: number,
  clausePath: string,
  number: string | null,
  heading: string | null,
  text: string,
  charStart: number,
): SegmentedClause => ({
  ordinal,
  level,
  clausePath,
  number,
  heading,
  text,
  charStart,
  charEnd: charStart + text.length,
  sha256: createHash('sha256').update(text).digest('hex'),
  clauseType: classifyClause(heading, text),
});
