/** A moment for people: "7 Dec 2026, 09:41" in the workspace locale and the viewer's time zone. */
export const formatDateTime = (
  iso: string | null | undefined,
  locale: string,
): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
