/**
 * A window of `chars` characters around the first case-insensitive occurrence of `needle` in `text`, cut on
 * word boundaries where possible and marked with an ellipsis at each cut end. Falls back to the opening of the
 * text when the needle is absent, so a hit on heading or subject still shows how the clause begins.
 */
export const excerptAround = (
  text: string,
  needle: string | undefined,
  chars: number,
): { excerpt: string; matchedAt: number | null } => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= chars)
    return {
      excerpt: clean,
      matchedAt: needle ? indexOf(clean, needle) : null,
    };
  const at = needle ? indexOf(clean, needle) : -1;
  if (at < 0)
    return { excerpt: `${cutEnd(clean.slice(0, chars))}...`, matchedAt: null };
  const half = Math.floor((chars - Math.min(needle!.length, chars)) / 2);
  let start = Math.max(0, at - half);
  let end = Math.min(clean.length, start + chars);
  if (end - start < chars) start = Math.max(0, end - chars);
  const head =
    start > 0 ? `...${cutStart(clean.slice(start, at))}` : clean.slice(0, at);
  const tail =
    end < clean.length ? `${cutEnd(clean.slice(at, end))}...` : clean.slice(at);
  return { excerpt: `${head}${tail}`, matchedAt: at };
};

const indexOf = (haystack: string, needle: string): number =>
  haystack.toLowerCase().indexOf(needle.toLowerCase());

/** Drops a leading partial word. */
const cutStart = (s: string): string => {
  const space = s.indexOf(' ');
  return space > 0 && space < 20 ? s.slice(space + 1) : s;
};

/** Drops a trailing partial word. */
const cutEnd = (s: string): string => {
  const space = s.lastIndexOf(' ');
  return space > s.length - 20 && space > 0 ? s.slice(0, space) : s;
};
