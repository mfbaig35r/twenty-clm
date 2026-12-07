/** Contract fields a provider may propose. counterpartyName resolves to the Company relation on accept. */
export const CONTRACT_TYPES = [
  'NDA',
  'MSA',
  'SOW',
  'SAAS',
  'VENDOR',
  'EMPLOYMENT',
  'LICENSE',
  'LEASE',
  'OTHER',
] as const;
export const EXTRACTABLE_FIELDS = [
  'name',
  'contractType',
  'counterpartyName',
  'effectiveDate',
  'endDate',
  'noticePeriodDays',
  'autoRenew',
  'governingLaw',
  'value',
] as const;
export type ExtractableField = (typeof EXTRACTABLE_FIELDS)[number];

export const FIELD_LABEL: Record<ExtractableField, string> = {
  name: 'Title',
  contractType: 'Type',
  counterpartyName: 'Counterparty',
  effectiveDate: 'Effective date',
  endDate: 'End date',
  noticePeriodDays: 'Notice period (days)',
  autoRenew: 'Auto-renews',
  governingLaw: 'Governing law',
  value: 'Value',
};

export type Proposal = {
  field: ExtractableField;
  /** Display form; coerced to the field's type on accept (dates YYYY-MM-DD, value "GBP 125000", booleans true/false). */
  value: string;
  /** 0 to 1. */
  confidence: number;
  /** The passage the value was read from, verbatim. */
  quote: string;
};

export type ExtractionProvider = {
  name: string;
  model: string;
  extract: (text: string) => Promise<Proposal[]>;
};

export const isExtractableField = (field: string): field is ExtractableField =>
  (EXTRACTABLE_FIELDS as readonly string[]).includes(field);
