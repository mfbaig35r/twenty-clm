/**
 * The host of a stored company web address, lower case, without scheme, "www." or path: "https://www.Acme.com/x"
 * and "acme.com" are both "acme.com". Empty when nothing host-like is there.
 */
export const hostOf = (url: string | null | undefined): string => {
  const flat = (url ?? '').trim().toLowerCase();
  if (!flat) return '';
  const noScheme = flat.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  const host = noScheme.split(/[/?#]/)[0]?.replace(/^www\./, '') ?? '';
  return /^[a-z0-9.-]+$/.test(host) ? host : '';
};

/** The domain of an email address as written in a From header ("Jane <jane@Acme.com>" -> "acme.com"). */
export const senderDomain = (from: string | null | undefined): string =>
  (from ?? '')
    .match(/@([a-z0-9.-]+)/i)?.[1]
    ?.toLowerCase()
    .replace(/>.*$/, '') ?? '';

/**
 * Companies whose stored host is exactly the sender's domain. "acme.com" matches "https://acme.com" and not
 * "notacme.com" or "acme.com.evil.example"; a substring match would have matched both.
 */
export const companiesAtDomain = <
  T extends { domainName?: { primaryLinkUrl?: string | null } | null },
>(
  companies: readonly T[],
  domain: string,
): T[] =>
  domain
    ? companies.filter((c) => hostOf(c.domainName?.primaryLinkUrl) === domain)
    : [];
