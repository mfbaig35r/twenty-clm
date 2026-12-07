export type GuessedContractType =
  | 'NDA'
  | 'MSA'
  | 'SOW'
  | 'SAAS'
  | 'LEASE'
  | 'LICENSE'
  | 'EMPLOYMENT'
  | 'VENDOR'
  | 'OTHER';

const RULES: [RegExp, GuessedContractType][] = [
  [/\bnda\b|non[- ]?disclosure|confidentiality/i, 'NDA'],
  [/\bmsa\b|master services?/i, 'MSA'],
  [/\bsow\b|statement of work|work order/i, 'SOW'],
  [/\bsaas\b|subscription/i, 'SAAS'],
  [/\blease\b|tenancy/i, 'LEASE'],
  [/\blicen[cs]e\b|licensing/i, 'LICENSE'],
  [/employment|offer letter|contractor agreement/i, 'EMPLOYMENT'],
  [/vendor|supplier|procurement|purchase/i, 'VENDOR'],
];

/** A first guess at the contract type from free text (an email subject); legal corrects it on triage. */
export const guessContractType = (text: string): GuessedContractType =>
  RULES.find(([pattern]) => pattern.test(text))?.[1] ?? 'OTHER';

/** "Re: Fwd: NDA for Acme" to "NDA for Acme". */
export const cleanSubject = (subject: string): string =>
  subject.replace(/^\s*((re|fw|fwd|aw|tr)\s*:\s*)+/i, '').trim() ||
  'Contract request by email';
