export type Recurrence = 'NONE' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY';

const MONTHS: Record<Exclude<Recurrence, 'NONE'>, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  ANNUALLY: 12,
};

/**
 * The due date of the next occurrence of a recurring obligation, as YYYY-MM-DD.
 * Calendar months, clamped to the last day when the month is shorter (31 Jan → 28 Feb → 31 Mar is not
 * what people mean; 31 Jan → 28 Feb → 28 Mar is, so the day of month follows the previous due date).
 * Returns null for a one-off obligation.
 */
export const nextOccurrence = (
  dueDate: string,
  recurrence: Recurrence,
): string | null => {
  if (recurrence === 'NONE') return null;
  const [y, m, d] = dueDate.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + MONTHS[recurrence], 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
};
