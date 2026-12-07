import { type ClauseType } from 'src/clauses/clause-types';

export type ClauseForExtraction = {
  id: string;
  clausePath: string;
  clauseType: ClauseType | string;
  ordinal: number | null;
  text: string;
};

/** The clause types that carry the fields extraction proposes, in reading order. */
const FOCUS_TYPES: readonly string[] = [
  'PARTIES',
  'RECITALS',
  'DEFINITIONS',
  'TERM',
  'TERMINATION',
  'PAYMENT',
  'PRICING',
  'GOVERNING_LAW',
  'NOTICES',
  'ASSIGNMENT',
];
const MAX_CHARS = 60_000;

/**
 * The text a provider should read: the preamble and the clauses whose type carries a contract value, in document
 * order, then the rest until the budget runs out. A contract's term is in its Term clause, not on page 40.
 */
export const focusTextFromClauses = (
  clauses: ClauseForExtraction[],
): string => {
  const ordered = [...clauses].sort(
    (a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0),
  );
  const preamble = ordered.filter(
    (c) => c.clausePath === '0' || c.clausePath.startsWith('0.'),
  );
  const focus = ordered.filter(
    (c) => !preamble.includes(c) && FOCUS_TYPES.includes(c.clauseType),
  );
  const rest = ordered.filter(
    (c) => !preamble.includes(c) && !focus.includes(c),
  );
  const parts: string[] = [];
  let used = 0;
  for (const c of [...preamble, ...focus, ...rest]) {
    if (used + c.text.length > MAX_CHARS) break;
    parts.push(c.text);
    used += c.text.length + 2;
  }
  return parts.join('\n\n');
};

const normalise = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** The clause a quoted passage came from, or null when no clause contains it. */
export const locateQuote = (
  clauses: ClauseForExtraction[],
  quote: string,
): string | null => {
  const needle = normalise(quote).slice(0, 200);
  if (needle.length < 12) return null;
  const hit = clauses.find((c) => normalise(c.text).includes(needle));
  return hit?.id ?? null;
};
