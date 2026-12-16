import { createHash } from 'node:crypto';

import { classifyClause } from 'src/clauses/classify-clause.util';
import { type DocumentParagraph } from 'src/types/document-paragraph';
import { type Segmentation } from 'src/types/segmentation';
import { type SegmentedClause } from 'src/types/segmented-clause';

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
  p: DocumentParagraph,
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
 * Cuts a document's paragraphs into clauses from their numbering, heading styles and short emphatic lines.
 * Deterministic, lossless: every paragraph lands in exactly one clause, and the result reports its own coverage.
 */
export const segmentParagraphs = (
  paragraphs: DocumentParagraph[],
): Segmentation => {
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
