import { type ContractDeadline } from 'src/types/contract-deadline';

type ContractDates = {
  endDate: string | null;
  noticePeriodDays: number | null;
  autoRenew: boolean;
};

const shiftDays = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/**
 * The dates a legal team must not miss on a contract: the last day to serve notice
 * (end date minus the notice period) and the end date itself. No end date, no deadlines.
 */
export const computeContractDeadlines = ({
  endDate,
  noticePeriodDays,
  autoRenew,
}: ContractDates): ContractDeadline[] => {
  if (!endDate) return [];
  const deadlines: ContractDeadline[] = [];
  if (noticePeriodDays && noticePeriodDays > 0) {
    deadlines.push({
      kind: 'RENEWAL_NOTICE',
      dueDate: shiftDays(endDate, -noticePeriodDays),
    });
  }
  // An auto-renewing contract has no expiry to track, only the notice window; a fixed-term one expires.
  if (!autoRenew)
    deadlines.push({ kind: 'EXPIRY', dueDate: endDate.slice(0, 10) });
  return deadlines;
};
