/** Whole days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD); negative when already past. */
export const daysUntil = (today: string, date: string): number =>
  Math.round(
    (Date.parse(`${date.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${today.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );
