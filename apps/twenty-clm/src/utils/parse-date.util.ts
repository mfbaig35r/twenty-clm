const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

/** "1 January 2027", "January 1, 2027" or "2027-01-01" to YYYY-MM-DD; null when it is not a date. */
export const parseDate = (raw: string): string | null => {
  const iso = raw.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = raw.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:day\s+of\s+)?([A-Za-z]+),?\s+(\d{4})\b/,
  );
  const mdy = raw.match(
    /\b([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/,
  );
  const [d, m, y] = dmy
    ? [dmy[1], dmy[2], dmy[3]]
    : mdy
      ? [mdy[2], mdy[1], mdy[3]]
      : [null, null, null];
  if (!d || !m || !y) return null;
  const month = MONTHS.indexOf(m.toLowerCase());
  if (month < 0) return null;
  return `${y}-${String(month + 1).padStart(2, '0')}-${String(Number(d)).padStart(2, '0')}`;
};
