/**
 * One spelling of "the same words": runs of whitespace collapse to a space and the ends are trimmed; lower case
 * unless `keepCase` is set. Comparisons across the app (quotes against clause text, facts against values,
 * headings between versions) all go through here so they agree on what counts as equal.
 */
export const normaliseText = (
  text: string | null | undefined,
  options: { keepCase?: boolean } = {},
): string => {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  return options.keepCase ? flat : flat.toLowerCase();
};
