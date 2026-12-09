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

/**
 * Spellings of one concept that documents and models use interchangeably. Stored subjects take the first form;
 * searches match every form. Small on purpose: each pair is a spelling, never a judgement that two ideas are one.
 */
export const SUBJECT_SYNONYMS: readonly (readonly string[])[] = [
  [
    'change of control',
    'change in control',
    'change-of-control',
    'change-in-control',
  ],
  [
    'most favoured nation',
    'most favored nation',
    'most-favoured-nation',
    'most-favored-nation',
  ],
  [
    'non-compete',
    'non compete',
    'noncompete',
    'non-competition',
    'noncompetition',
  ],
  ['non-solicitation', 'non solicitation', 'nonsolicitation', 'non-solicit'],
];

const synonymPattern = (forms: readonly string[]): RegExp =>
  new RegExp(
    `\\b(?:${forms.map((f) => f.replace(/[-\s]+/g, '[-\\s]+')).join('|')})\\b`,
    'gi',
  );

/** Every synonym group's spellings folded to the group's first form; case of the first letter is kept. */
export const canonicalSubject = (subject: string): string => {
  let out = subject;
  for (const forms of SUBJECT_SYNONYMS)
    out = out.replace(synonymPattern(forms), (m) =>
      /^[A-Z]/.test(m)
        ? forms[0].charAt(0).toUpperCase() + forms[0].slice(1)
        : forms[0],
    );
  return out;
};

/**
 * The spellings a search phrase should also match: the phrase itself plus, for each synonym group it contains,
 * the phrase with that group's other forms substituted. Pattern matching is literal, so this is where "change in
 * control" finds "change of control" clauses and the other way round.
 */
export const phraseVariants = (phrase: string): string[] => {
  const out = new Set([phrase]);
  for (const forms of SUBJECT_SYNONYMS) {
    const re = synonymPattern(forms);
    if (!re.test(phrase)) continue;
    for (const form of forms)
      out.add(phrase.replace(synonymPattern(forms), form));
  }
  return [...out];
};

/** Sentence case, single spaces, no trailing punctuation, capped. "NEGATIVE COVENANTS." becomes "Negative covenants". */
export const normaliseSubject = (raw: string): string => {
  let s = raw
    .replace(/\s+/g, ' ')
    .replace(/[\s.:;,\-–]+$/g, '')
    .trim();
  if (!s) return '';
  if (ALL_CAPS_WORDS.test(s)) s = s.toLowerCase();
  s = canonicalSubject(s);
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
