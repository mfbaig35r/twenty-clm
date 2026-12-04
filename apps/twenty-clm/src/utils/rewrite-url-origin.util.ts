/**
 * OnlyOffice hands back download URLs on the origin it believes it has (the browser-facing one).
 * Twenty's runtime may need to reach it on a different host, so swap the origin and keep the path.
 */
export const rewriteUrlOrigin = (url: string, newOrigin: string): string => {
  const parsed = new URL(url);
  const target = new URL(newOrigin);
  parsed.protocol = target.protocol;
  parsed.host = target.host;
  return parsed.toString();
};
