const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const iso = (y: number, m: number, d: number): string | null => {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return date.toISOString().slice(0, 10);
};

/**
 * A date as an export writes it: 2024-03-01, 03/01/2024 (month first, as US systems and Excel in the US write it),
 * 1 March 2024, March 1, 2024, or an Excel serial day number. Null when it cannot be read: a person decides.
 */
export const parseDate = (raw: string): string | null => {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    return iso(y, Number(m[1]), Number(m[2]));
  }
  m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i);
  if (m)
    return iso(
      Number(m[3]),
      MONTHS.indexOf((m[2] ?? '').toLowerCase()) + 1,
      Number(m[1]),
    );
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (m)
    return iso(
      Number(m[3]),
      MONTHS.indexOf((m[1] ?? '').toLowerCase()) + 1,
      Number(m[2]),
    );
  if (/^\d{5}$/.test(s)) {
    const serial = Number(s);
    if (serial > 20000 && serial < 80000)
      return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000)
        .toISOString()
        .slice(0, 10);
  }
  return null;
};

const SYMBOLS: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
};

/**
 * An amount, with its currency when the cell says it: "$80,000", "1,200,000 EUR", "USD 80000", "80000". Thousands
 * separators are commas; a European "1.200.000,00" is not read and comes back as a problem for a person.
 */
export const parseMoney = (
  raw: string,
): { amount: number; currency: string | null } | null => {
  const s = raw.trim();
  if (!s) return null;
  const code = s.match(/\b([A-Z]{3})\b/)?.[1] ?? null;
  const symbol = Object.keys(SYMBOLS).find((k) => s.includes(k));
  if (/\d\.\d{3}[.,]/.test(s) && /,\d{1,2}$/.test(s)) return null;
  const digits = s.replace(/[^0-9.-]/g, '');
  if (!/\d/.test(digits)) return null;
  const amount = Number(digits);
  if (!Number.isFinite(amount)) return null;
  return {
    amount,
    currency: code ?? (symbol ? (SYMBOLS[symbol] ?? null) : null),
  };
};

/** Yes or no as exports write it; null for anything else. */
export const parseYesNo = (raw: string): boolean | null => {
  const s = raw.trim().toLowerCase();
  if (/^(yes|y|true|1|auto|automatic|evergreen)$/.test(s)) return true;
  if (/^(no|n|false|0|none|manual)$/.test(s)) return false;
  return null;
};

/** A notice period in days: "90", "90 days", "3 months" (90), "2 weeks" (14). */
export const parseDays = (raw: string): number | null => {
  const m = raw
    .trim()
    .toLowerCase()
    .match(
      /^(\d+(?:\.\d+)?)\s*(d|day|days|w|wk|week|weeks|m|mo|month|months)?$/,
    );
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2] ?? 'days';
  return Math.round(
    unit.startsWith('w') ? n * 7 : unit.startsWith('m') ? n * 30 : n,
  );
};

const TYPES: [string, RegExp][] = [
  ['NDA', /\b(nda|non ?disclosure|confidentiality)\b/],
  ['MSA', /\b(msa|master (services|service|agreement))\b/],
  ['SOW', /\b(sow|statement of work|work order)\b/],
  ['SAAS', /\b(saas|subscription|software as a service|cloud)\b/],
  ['LICENSE', /\b(licen[cs]e|eula)\b/],
  ['LEASE', /\b(lease|sublease|rental)\b/],
  [
    'EMPLOYMENT',
    /\b(employment|offer letter|severance|consulting agreement)\b/,
  ],
  ['VENDOR', /\b(vendor|supplier|purchase|procurement)\b/],
];

/** The contract type an export's category names, or OTHER when it names none of ours. */
export const mapType = (raw: string): string => {
  const s = raw.trim().toLowerCase();
  return TYPES.find(([, re]) => re.test(s))?.[0] ?? 'OTHER';
};

const STATUSES: [string, RegExp][] = [
  ['EXPIRED', /\b(expired|lapsed|ended)\b/],
  ['TERMINATED', /\b(terminated|cancell?ed|void)\b/],
  ['RENEWED', /\b(renewed)\b/],
  ['ACTIVE', /\b(active|executed|in effect|in force|current|live|signed)\b/],
  ['DRAFT', /\b(draft|drafting)\b/],
  ['IN_NEGOTIATION', /\b(negotiat|redline|review)/],
  ['OUT_FOR_SIGNATURE', /\b(out for signature|sent for signature|signing)\b/],
  ['REQUESTED', /\b(request)/],
];

/** Our status for an export's status, or null when it names none: the contract is left without one. */
export const mapStatus = (raw: string): string | null => {
  const s = raw.trim().toLowerCase();
  return STATUSES.find(([, re]) => re.test(s))?.[0] ?? null;
};
