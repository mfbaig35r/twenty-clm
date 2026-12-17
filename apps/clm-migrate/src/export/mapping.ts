/** The contract fields an export's columns can fill, plus the file and the export's own id. */
export const TARGETS = [
  'name',
  'contractType',
  'status',
  'counterparty',
  'effectiveDate',
  'endDate',
  'value',
  'currency',
  'noticePeriodDays',
  'autoRenew',
  'governingLaw',
  'file',
  'externalId',
] as const;
export type Target = (typeof TARGETS)[number];

/** Column name (as in the export) to the field it fills; null for a column kept only in the summary. */
export type Mapping = Record<string, Target | null>;

// Header words that name each field, tried in order; the first column to match a field takes it.
const SYNONYMS: [Target, RegExp][] = [
  [
    'externalId',
    /^(contract |record |agreement )?(id|number|no|#|ref|reference)$/,
  ],
  ['file', /(file|document|attachment|pdf|path|filename)/],
  [
    'counterparty',
    /(counterparty|counter party|vendor|supplier|customer|client|other party|third party|company|party name)/,
  ],
  ['contractType', /(contract |agreement |document )?(type|category|kind)$/],
  ['status', /(status|stage|state)$/],
  [
    'effectiveDate',
    /(effective|start|commencement|execution|signed) ?(date)?$/,
  ],
  ['endDate', /(end|expiration|expiry|termination|renewal) ?(date)?$/],
  ['noticePeriodDays', /(notice)/],
  ['autoRenew', /(auto ?renew|evergreen|automatic renewal)/],
  ['currency', /^(currency|ccy)$/],
  ['value', /(value|amount|tcv|acv|price|fee|total)/],
  ['governingLaw', /(governing law|jurisdiction|law)/],
  ['name', /(contract|agreement|title|name|subject)/],
];

const normalise = (h: string) =>
  h
    .toLowerCase()
    .replace(/[_\-./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Proposes which column fills which contract field, from the header names alone, each field once. A proposal for a
 * person to check and edit, never applied without the mapping file it is written to.
 */
export const proposeMapping = (headers: readonly string[]): Mapping => {
  const taken = new Set<Target>();
  const mapping: Mapping = {};
  for (const header of headers) mapping[header] = null;
  for (const [target, pattern] of SYNONYMS)
    for (const header of headers) {
      if (taken.has(target) || mapping[header] !== null) continue;
      if (pattern.test(normalise(header))) {
        mapping[header] = target;
        taken.add(target);
      }
    }
  return mapping;
};
