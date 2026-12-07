/**
 * A day for people: "7 Dec 2026" in the workspace locale. Accepts the API's YYYY-MM-DD dates and full
 * timestamps. A bare date is read as UTC so it never shifts a day in western time zones.
 */
export const formatDate = (
  iso: string | null | undefined,
  locale: string,
): string => {
  if (!iso) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const date = new Date(dateOnly ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  });
};
