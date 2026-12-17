import { type ParentProposal } from 'src/types/parent-proposal';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const MONTH = `(${MONTHS.join('|')})`;
const DATE_PATTERNS: [
  RegExp,
  (m: RegExpMatchArray) => [number, number, number],
][] = [
  // March 1, 2024
  [
    new RegExp(`${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, 'gi'),
    (m) => [
      Number(m[3]),
      MONTHS.indexOf((m[1] ?? '').toLowerCase()) + 1,
      Number(m[2]),
    ],
  ],
  // 1 March 2024, the 15th day of December 2021
  [
    new RegExp(
      `(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?${MONTH},?\\s+(\\d{4})`,
      'gi',
    ),
    (m) => [
      Number(m[3]),
      MONTHS.indexOf((m[2] ?? '').toLowerCase()) + 1,
      Number(m[1]),
    ],
  ],
  // 03/01/2024 (month first, as US filings write it)
  [
    /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
    (m) => [Number(m[3]), Number(m[1]), Number(m[2])],
  ],
];

const iso = ([y, m, d]: [number, number, number]) =>
  m >= 1 && m <= 12 && d >= 1 && d <= 31
    ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    : null;

/** Every date written in the text, as ISO dates. */
const datesIn = (text: string): Set<string> => {
  const out = new Set<string>();
  for (const [re, parts] of DATE_PATTERNS)
    for (const m of text.matchAll(re)) {
      const d = iso(parts(m));
      if (d) out.add(d);
    }
  return out;
};

const KIND = '(?:Agreement|Lease|Contract|Licen[cs]e|Note|Indenture|Plan)';
// "... Amendment to the Master Services Agreement", "... under that certain Credit Agreement", "amends the Lease".
const REFERENCE = new RegExp(
  `(?:amendment\\s+(?:no\\.?\\s*\\d+\\s+)?to|amends|amending|under|pursuant\\s+to|supplement(?:al)?\\s+to|addendum\\s+to)\\s+(?:that\\s+certain\\s+|the\\s+|an?\\s+)?((?:[A-Z][\\w&’'.-]*\\s+){0,8}?${KIND})`,
  'gi',
);
const CHILD_HEADING =
  /\b(amendment|statement of work|order form|addendum|supplement|change order|work order)\b/i;

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The agreement a document says it amends or works under, with the date it gives for it, if any. */
export const parentReference = (
  opening: string,
): { title: string; date: string | null } | null => {
  // The heading names the agreement without a date ("FIRST AMENDMENT TO MASTER SERVICES AGREEMENT"); the recital
  // usually gives both. Prefer a reference with its date, fall back to the first one named.
  let first: { title: string; date: string | null } | null = null;
  for (const m of opening.matchAll(REFERENCE)) {
    const title = (m[1] ?? '').trim();
    if (title.split(/\s+/).length < 2) continue;
    // The date that follows the title closely: "dated March 1, 2024", "effective as of 1 March 2024".
    const end = (m.index ?? 0) + m[0].length;
    const near =
      opening
        .slice(end, end + 160)
        .match(/^[^.;]*?\b(?:dated|effective|entered into)\b[^.;]*/i)?.[0] ??
      '';
    const [date] = [...datesIn(near)];
    if (date) return { title, date };
    first = first ?? { title, date: null };
  }
  return first;
};

/**
 * Proposes parents for documents that amend or work under another agreement: a child is a document whose heading
 * or intent says amendment, statement of work, order or the like and whose opening names the agreement; its parent
 * is the document whose own opening carries that title and, when the child gives one, that date. Only a single
 * title-and-date match is proposed as the parent; a title-only match, or several, is reported for a person.
 */
export const proposeParents = (
  docs: readonly { id: string; opening: string; intent?: string | null }[],
): ParentProposal[] => {
  const openings = docs.map((d) => ({
    id: d.id,
    text: normalise(d.opening.slice(0, 2500)),
    dates: datesIn(d.opening.slice(0, 2500)),
  }));
  // A document that names a parent is a child; children are never offered as parents (a second amendment amends
  // the agreement, not the first amendment).
  const children = docs.flatMap((doc) => {
    const isChild =
      doc.intent === 'AMENDMENT' ||
      doc.intent === 'SCOPED_ENGAGEMENT' ||
      CHILD_HEADING.test(doc.opening.slice(0, 300));
    const reference = isChild
      ? parentReference(doc.opening.slice(0, 3000))
      : null;
    return reference ? [{ id: doc.id, reference }] : [];
  });
  const childIds = new Set(children.map((c) => c.id));
  const parents = openings.filter((o) => !childIds.has(o.id));
  const proposals: ParentProposal[] = [];
  for (const { id, reference } of children) {
    const title = normalise(reference.title);
    const named = parents.filter((o) => o.text.includes(title));
    const dated = reference.date
      ? named.filter((o) => o.dates.has(reference.date as string))
      : [];
    const [only] = dated;
    const match: ParentProposal['match'] =
      dated.length === 1
        ? 'title and date'
        : dated.length > 1 || (!reference.date && named.length > 1)
          ? 'ambiguous'
          : named.length >= 1
            ? 'title only'
            : 'not found';
    proposals.push({
      childId: id,
      parentId: match === 'title and date' && only ? only.id : null,
      reference,
      match,
      candidates: (dated.length ? dated : named).map((o) => o.id),
    });
  }
  return proposals;
};
