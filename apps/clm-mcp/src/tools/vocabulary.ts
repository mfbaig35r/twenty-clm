/** Mirrors the app's select vocabularies; the adapter's schema carries them so a model never guesses a value. */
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

export const CONTRACT_STATUSES = [
  'REQUESTED',
  'DRAFT',
  'IN_NEGOTIATION',
  'PENDING_APPROVAL',
  'APPROVED',
  'OUT_FOR_SIGNATURE',
  'SIGNED',
  'ACTIVE',
  'EXPIRING',
  'RENEWED',
  'TERMINATED',
  'EXPIRED',
] as const;

export const CLAUSE_TYPES = [
  'DEFINITIONS',
  'PARTIES',
  'RECITALS',
  'TERM',
  'TERMINATION',
  'PAYMENT',
  'PRICING',
  'CONFIDENTIALITY',
  'INTELLECTUAL_PROPERTY',
  'INDEMNITY',
  'LIABILITY',
  'WARRANTIES',
  'GOVERNING_LAW',
  'DISPUTES',
  'NOTICES',
  'ASSIGNMENT',
  'FORCE_MAJEURE',
  'INSURANCE',
  'DATA_PROTECTION',
  'NON_COMPETE',
  'SIGNATURES',
  'SCHEDULE',
  'OTHER',
] as const;

export const CONTRACT_INCLUDES = [
  'digest',
  'proposals',
  'obligations',
  'approvals',
  'versions',
  'deadlines',
  'actions',
] as const;

export const OBLIGATION_KINDS = [
  'RENEWAL_NOTICE',
  'EXPIRY',
  'PAYMENT',
  'DELIVERABLE',
  'REPORTING',
  'OTHER',
] as const;

export const OBLIGATION_STATUSES = [
  'OPEN',
  'DONE',
  'OVERDUE',
  'CANCELLED',
] as const;
