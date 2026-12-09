/**
 * The select vocabularies of the Contract object, for validating route input before it reaches a typed filter.
 * Mirrors `src/objects/contract.ts`; the spec beside this file fails when the two drift.
 */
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
export type ContractType = (typeof CONTRACT_TYPES)[number];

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
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

/** Statuses under which a contract binds the parties today and renewal planning applies. */
export const LIVE_STATUSES: readonly ContractStatus[] = [
  'SIGNED',
  'ACTIVE',
  'EXPIRING',
  'RENEWED',
];

export const DOCUMENT_INTENTS = [
  'PRIMARY_CONTRACT',
  'AMENDMENT',
  'SCOPED_ENGAGEMENT',
  'UNILATERAL',
  'OTHER',
] as const;

/** The Obligation object's select vocabularies; mirrors `src/objects/obligation.ts`, checked by the same spec. */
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

/** Keeps only the values the vocabulary knows; unknown ones are reported back to the caller, never silently dropped. */
export const pickKnown = <T extends string>(
  values: readonly string[] | undefined,
  vocabulary: readonly T[],
): { known: T[]; unknown: string[] } => {
  const known: T[] = [];
  const unknown: string[] = [];
  for (const v of values ?? [])
    if ((vocabulary as readonly string[]).includes(v)) known.push(v as T);
    else unknown.push(v);
  return { known, unknown };
};
