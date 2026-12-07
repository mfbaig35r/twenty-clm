import { normaliseText } from 'src/utils/normalise-text.util';
import { parseDate } from 'src/utils/parse-date.util';

export type EntityType =
  | 'PARTY'
  | 'DEFINED_TERM'
  | 'DATE'
  | 'AMOUNT'
  | 'DURATION'
  | 'GOVERNING_LAW'
  | 'PLACE'
  | 'PERSON'
  | 'EMAIL'
  | 'ADDRESS';

export type ExtractedEntity = {
  entityType: EntityType;
  value: string;
  normalizedValue: string;
  role: string | null;
  charStart: number;
  charEnd: number;
  confidence: number;
};

const DATE =
  /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:day\s+of\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December),?\s+\d{4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/g;
const AMOUNT =
  /(?:(GBP|USD|EUR|CAD|AUD|£|\$|€)\s?([\d,]{1,20}(?:\.\d+)?)(?:\s?(million|billion|thousand))?|([\d,]{1,20}(?:\.\d+)?)\s?(million|billion|thousand)?\s(dollars|pounds|euros))/gi;
const NUMBER_WORD =
  '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|eighteen|twenty|thirty|forty|forty-five|fifty|sixty|ninety|(?:one )?hundred(?: and)?(?: [a-z]+)?|[a-z]+-[a-z]+)';
const DURATION = new RegExp(
  `\\b(?:(${NUMBER_WORD})\\s*)?\\((\\d+)\\)\\s*(day|month|year|week|business day)s?\\b|\\b(\\d+)\\s+(day|month|year|week|business day)s?\\b`,
  'gi',
);
const DEFINED =
  /\((?:the|this|a|an|collectively,?|each,?|together,?)?\s*(?:"|“)([A-Z][^"”]{1,60})(?:"|”)\)/g;
const DEFINED_INLINE =
  /\b(?:each,? an?|an?|the|collectively,?|together,?|hereinafter,?|as|referred to as)\s+(?:"|“)([A-Z][^"”]{1,60})(?:"|”)/g;
// Definitions sections: "Closing Date" means ..., "Person" shall include ..., 'Affiliate' has the meaning ...
const DEFINED_MEANS =
  /(?:^|[\n.;:]\s*)(?:\(?[a-z0-9]{1,3}\)\s*)?["“']([A-Z][^"”'\n]{1,70})["”']\s+(?:shall\s+|will\s+)?(?:means?|has the meanings?|have the meanings?|shall have the meanings?|includes?|refers? to|is defined)/g;
const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// "governed by the laws of", "construed in accordance with, and governed by, the laws of", "governed by and construed under the laws of"
const LAW =
  /governed (?:by|in all respects by)[^.;]{0,60}?\b(?:internal |substantive )?laws? of (?:the )?(?:(?:[Ss]tate|[Cc]ommonwealth|[Pp]rovince) of )?([A-Z][A-Za-z]+(?:[ ,&]+(?:and |the |of )?[A-Z][A-Za-z]+)*)/g;
const PARTY =
  /\b(?:between|among)\s+(.{3,1500}?)(?:(?<![A-Z])[.;]\s|\s+(?:WHEREAS|RECITALS|WITNESSETH|NOW, THEREFORE|The parties|This Agreement|Background|1\.\s)|$)/is;
// Each party runs up to its short name in brackets: Olin Corporation, a Virginia corporation ("Supplier")
const PARTY_WITH_SHORT_NAME =
  /([A-Z][A-Za-z0-9&.,'’\- ]{2,80}?)(?:,\s*(?:an?\s+[^()]{0,80}?))?\s*\((?:the\s+|a\s+|an\s+|hereinafter,?\s+)?(?:"|“)([^"”]{1,40})(?:"|”)[^()]*\)/g;
const CURRENCY: Record<string, string> = {
  '£': 'GBP',
  $: 'USD',
  '€': 'EUR',
  dollars: 'USD',
  pounds: 'GBP',
  euros: 'EUR',
};
const MULT: Record<string, number> = {
  thousand: 1e3,
  million: 1e6,
  billion: 1e9,
};

const KEEP_UPPER = new Set([
  'LLC',
  'LLC,',
  'LLP',
  'LLP,',
  'LP',
  'LP,',
  'L.P.',
  'L.L.C.',
  'PLC',
  'PLC,',
  'N.A.',
  'S.A.',
  'N.V.',
  'B.V.',
  'AG',
  'SE',
  'US',
  'U.S.',
  'UK',
  'U.K.',
  'USA',
  'AB',
  'AS',
  'SA',
  'SPA',
  'S.P.A.',
  'GMBH',
]);
/** "PLUG POWER INC., a" as written becomes "Plug Power Inc." for matching; names that already have case are kept. */
export const normalisePartyName = (name: string): string => {
  const clean = normaliseText(name, { keepCase: true }).replace(/[,\s]+$/, '');
  if (clean !== clean.toUpperCase()) return clean;
  return clean
    .split(' ')
    .map((w) =>
      KEEP_UPPER.has(w) || /^[A-Z](\.[A-Z])+\.?$/.test(w)
        ? w
        : w.charAt(0) + w.slice(1).toLowerCase(),
    )
    .join(' ');
};

type Reader = (text: string) => ExtractedEntity[];

/** Two matches of one kind at the same offset are one entity; the first reading wins. */
const dedupeByOffset = (entities: ExtractedEntity[]): ExtractedEntity[] => {
  const out: ExtractedEntity[] = [];
  for (const e of entities)
    if (
      !out.some(
        (x) => x.entityType === e.entityType && x.charStart === e.charStart,
      )
    )
      out.push(e);
  return out;
};

const at = (m: RegExpMatchArray): number => m.index ?? 0;

const readDates: Reader = (text) =>
  [...text.matchAll(DATE)].flatMap((m) => {
    const iso = parseDate(m[0]);
    if (!iso) return [];
    return [
      {
        entityType: 'DATE' as const,
        value: m[0],
        normalizedValue: iso,
        role: null,
        charStart: at(m),
        charEnd: at(m) + m[0].length,
        confidence: 0.9,
      },
    ];
  });

const readAmounts: Reader = (text) =>
  [...text.matchAll(AMOUNT)].flatMap((m) => {
    const raw = m[2] ?? m[4];
    const unit = (m[3] ?? m[5] ?? '').toLowerCase();
    const currency =
      CURRENCY[(m[1] ?? m[6] ?? '').toLowerCase()] ??
      ((m[1] ?? '').toUpperCase() || 'USD');
    const amount = Number(raw.replace(/,/g, '')) * (MULT[unit] ?? 1);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    return [
      {
        entityType: 'AMOUNT' as const,
        value: m[0].trim().replace(/[,.]$/, ''),
        normalizedValue: `${currency} ${amount}`,
        role: null,
        charStart: at(m),
        charEnd: at(m) + m[0].length,
        confidence: 0.8,
      },
    ];
  });

const readDurations: Reader = (text) =>
  [...text.matchAll(DURATION)].flatMap((m) => {
    const n = m[2] ? Number(m[2]) : m[3] ? Number(m[3]) : null;
    if (n === null || n <= 0) return [];
    // "thirty (30) days": the unit follows the bracketed figure, whatever the number word before it looked like.
    const unit = m[2]
      ? (m[0].match(/\)\s*(day|month|year|week|business day)/i)?.[1] ?? 'day')
      : (m[4] ?? 'day');
    return [
      {
        entityType: 'DURATION' as const,
        value: m[0].trim(),
        normalizedValue: `${n} ${unit.toLowerCase()}${n === 1 ? '' : 's'}`,
        role: null,
        charStart: at(m),
        charEnd: at(m) + m[0].length,
        confidence: 0.8,
      },
    ];
  });

/** Bracketed definitions first, then "Term" means lists, then terms defined in running text; one entry per term. */
const readDefinedTerms: Reader = (text) => {
  const out: ExtractedEntity[] = [];
  const term = (value: string, start: number, confidence: number) => ({
    entityType: 'DEFINED_TERM' as const,
    value,
    normalizedValue: value,
    role: value,
    charStart: start,
    charEnd: start + value.length,
    confidence,
  });
  const known = (value: string) => out.some((x) => x.value === value);
  for (const m of text.matchAll(DEFINED))
    out.push(term(m[1], at(m) + m[0].indexOf(m[1]), 0.9));
  for (const m of text.matchAll(DEFINED_MEANS)) {
    const value = m[1].trim();
    const start =
      at(m) + m[0].indexOf(m[1]) + (m[1].length - m[1].trimStart().length);
    if (value && !known(value)) out.push(term(value, start, 0.9));
  }
  // Terms defined in running text: each a “Party”, collectively the “Parties”, hereinafter the “Seller”.
  for (const m of text.matchAll(DEFINED_INLINE))
    if (!known(m[1])) out.push(term(m[1], at(m) + m[0].indexOf(m[1]), 0.8));
  return out;
};

const readEmails: Reader = (text) =>
  [...text.matchAll(EMAIL)].map((m) => ({
    entityType: 'EMAIL' as const,
    value: m[0],
    normalizedValue: m[0].toLowerCase(),
    role: null,
    charStart: at(m),
    charEnd: at(m) + m[0].length,
    confidence: 0.95,
  }));

const readGoverningLaw: Reader = (text) =>
  [...text.matchAll(LAW)].map((m) => ({
    entityType: 'GOVERNING_LAW' as const,
    value: m[1].trim(),
    normalizedValue: m[1].trim(),
    role: null,
    charStart: at(m) + m[0].indexOf(m[1]),
    charEnd: at(m) + m[0].indexOf(m[1]) + m[1].trim().length,
    confidence: 0.8,
  }));

/** The name as written, with the descriptors and addresses that run into it cut away. */
const partyName = (raw: string): string => {
  // "Walmart Inc. on its behalf and on behalf of its Affiliates" is one party with a descriptor hanging off it.
  let name = raw
    .replace(/^(?:and|AND)\s+/, '')
    .replace(
      /,?\s+(?:on its (?:own )?behalf|on behalf of|acting (?:by|through)|by and through|together with|individually|for itself|as)\b.*$/i,
      '',
    )
    .replace(/,$/, '')
    .trim();
  // An address bleeding in from the party before: "Strasse 40, 42859 Remscheid, Germany, and PLUG POWER, LLC" is Plug Power.
  if (/\d/.test(name) && /,\s+and\s+/.test(name)) {
    const afterAnd = name.split(/,\s+and\s+/);
    name = afterAnd[afterAnd.length - 1].trim();
  }
  // ... or trailing: "Joh. Vaillant GmbH u. Co., Berghauser Strasse 40, 42859 Remscheid, Germany" stops before the street.
  if (/\d/.test(name)) {
    const parts = name.split(/,\s+/);
    const i = parts.findIndex((seg) => /\d/.test(seg));
    if (i > 0) name = parts.slice(0, i).join(', ');
  }
  return name;
};

/** The parties named in a preamble ("between X ("Supplier") and Y ("Customer")"), each with its short name as role. */
const readParties: Reader = (text) => {
  const span = text.match(PARTY);
  if (!span) return [];
  const base = at(span) + span[0].indexOf(span[1]);
  return [...span[1].matchAll(PARTY_WITH_SHORT_NAME)].flatMap((p) => {
    const name = partyName(p[1]);
    if (name.length < 3 || /^(the|each|any|all|its|an?)$/i.test(name))
      return [];
    return [
      {
        entityType: 'PARTY' as const,
        value: name,
        normalizedValue: normalisePartyName(name),
        role: p[2],
        charStart: base + at(p),
        charEnd: base + at(p) + name.length,
        confidence: 0.75,
      },
    ];
  });
};

const READERS: Reader[] = [
  readDates,
  readAmounts,
  readDurations,
  readDefinedTerms,
  readEmails,
  readGoverningLaw,
];

/** The named things in one clause, by rules, each with its offsets inside the clause text. */
export const extractEntities = (
  text: string,
  options: { preamble?: boolean } = {},
): ExtractedEntity[] => {
  const readers = options.preamble ? [...READERS, readParties] : READERS;
  return dedupeByOffset(readers.flatMap((read) => read(text))).sort(
    (a, b) => a.charStart - b.charStart,
  );
};
