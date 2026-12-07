export const RENEWAL_DECISIONS = ['RENEW', 'RENEGOTIATE', 'TERMINATE'] as const;
type Decision = (typeof RENEWAL_DECISIONS)[number];

type ContractDates = {
  endDate: string | null;
  effectiveDate: string | null;
  noticePeriodDays: number | null;
};

type RenewalEffect = {
  contractStatus: 'RENEWED' | 'IN_NEGOTIATION' | 'TERMINATED';
  newEndDate: string | null;
  obligationOutcome: 'RENEWED' | 'RENEGOTIATED' | 'TERMINATED';
};

const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Length of the current term in days, or one year when the start is unknown. */
const termDays = ({ endDate, effectiveDate }: ContractDates): number => {
  if (!endDate || !effectiveDate) return 365;
  const days = Math.round(
    (Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${effectiveDate.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );
  return days > 0 ? days : 365;
};

/**
 * What a renewal decision does to the contract. Renewing rolls the end date forward by the
 * current term (or to the date the owner typed); renegotiating reopens the contract; terminating ends it.
 */
export const applyRenewalDecision = (
  decision: Decision,
  contract: ContractDates,
  requestedEndDate?: string | null,
): RenewalEffect => {
  if (decision === 'RENEW') {
    const base = contract.endDate ?? new Date().toISOString().slice(0, 10);
    return {
      contractStatus: 'RENEWED',
      newEndDate: requestedEndDate ?? addDays(base, termDays(contract)),
      obligationOutcome: 'RENEWED',
    };
  }
  if (decision === 'RENEGOTIATE')
    return {
      contractStatus: 'IN_NEGOTIATION',
      newEndDate: null,
      obligationOutcome: 'RENEGOTIATED',
    };
  if (decision === 'TERMINATE')
    return {
      contractStatus: 'TERMINATED',
      newEndDate: null,
      obligationOutcome: 'TERMINATED',
    };
  // Never let an unknown decision default to the most destructive branch.
  throw new Error(`Unknown renewal decision: ${String(decision)}`);
};
