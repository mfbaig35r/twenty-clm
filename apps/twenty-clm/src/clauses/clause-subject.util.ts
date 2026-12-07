/**
 * The subject of a clause: a few words naming what it regulates. Named by the model when one is configured;
 * otherwise taken from the heading when the heading is a real subject, and inherited by unheaded sub-clauses.
 */
const MAX = 60;
const PARTY_LIKE =
  /\b(inc|incorporated|llc|l\.l\.c|corp|corporation|ltd|limited|co|company|plc|gmbh|n\.a|s\.a|lp|l\.p)\.?,?$/i;
const FURNITURE =
  /^(exhibit|schedule|annex|appendix|attachment|table of contents|page|article|section)\b/i;
const ALL_CAPS_WORDS = /^[A-Z0-9\s,.;:/&'’()-]+$/;

/** Sentence case, single spaces, no trailing punctuation, capped. "NEGATIVE COVENANTS." becomes "Negative covenants". */
export const normaliseSubject = (raw: string): string => {
  let s = raw
    .replace(/\s+/g, ' ')
    .replace(/[\s.:;,\-–]+$/g, '')
    .trim();
  if (!s) return '';
  if (ALL_CAPS_WORDS.test(s)) s = s.toLowerCase();
  s = s.charAt(0).toUpperCase() + s.slice(1);
  // Keep acronyms and proper nouns the model wrote in mixed case; only lower-case a shouted heading.
  if (s.length > MAX) s = s.slice(0, MAX).replace(/\s+\S*$/, '');
  return s;
};

/** A heading usable as a subject, or null when it is a party name, exhibit label, number or furniture. */
export const subjectFromHeading = (
  heading: string | null | undefined,
): string | null => {
  if (!heading) return null;
  const flat = heading.replace(/\s+/g, ' ').trim();
  if (flat.length < 3 || flat.length > 90) return null;
  if (
    PARTY_LIKE.test(flat) ||
    FURNITURE.test(flat) ||
    /^[\d.()\s]+$/.test(flat) ||
    /^(in witness whereof|signatures?|preamble)$/i.test(flat)
  )
    return null;
  if (flat.split(' ').length > 8) return null;
  return normaliseSubject(flat) || null;
};
