/**
 * Deterministic keys and similarity for counterparty names. Nothing here decides anything: it proposes
 * clusters a person confirms. A richer engine (Thisness) can replace this file without touching the routes.
 */

const LEGAL_SUFFIX =
  /\b(incorporated|inc|corporation|corp|company|co|limited|ltd|llc|l\.l\.c|plc|lp|l\.p|llp|gmbh|ag|sa|s\.a|nv|n\.v|bv|b\.v|pty|national association|n\.a)\b\.?/g;
const DESCRIPTOR =
  /\b(an?|the)\s+((new york|delaware|california|nevada|texas|massachusetts|ohio|french|german|dutch|english)\s+)?(corporation|company|limited liability company|limited partnership|partnership|bank|trust)\b.*$/;

/** The comparable core of a company name: case, punctuation, legal form and jurisdiction descriptors removed. */
export const companyKey = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[“”"']/g, '')
    .replace(/\b([a-z])\.(?=[a-z]\.?)/g, '$1') // U.S. -> us, L.L.C. -> llc
    .replace(/&/g, ' and ')
    .replace(DESCRIPTOR, '')
    .replace(LEGAL_SUFFIX, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Short forms and spellings of a given name, each to one form, so Steve and Stephen Shute share a key. Only
 * forms with one common reading: Chris, Alex, Sam and Pat could be several names and stay as written.
 */
const GIVEN_NAME_FORM: Record<string, string> = Object.fromEntries(
  Object.entries({
    andrew: ['andy', 'drew'],
    anthony: ['tony'],
    benjamin: ['ben'],
    daniel: ['dan', 'danny'],
    david: ['dave'],
    elizabeth: ['liz', 'beth', 'betsy'],
    gregory: ['greg'],
    james: ['jim', 'jimmy'],
    jeffrey: ['jeff'],
    jennifer: ['jen', 'jenny'],
    joseph: ['joe', 'joey'],
    kenneth: ['ken'],
    margaret: ['peggy', 'maggie'],
    matthew: ['matt'],
    michael: ['mike'],
    nicholas: ['nick'],
    peter: ['pete'],
    richard: ['rich', 'rick', 'dick'],
    robert: ['bob', 'bobby', 'rob'],
    stephen: ['steve', 'steven'],
    susan: ['sue'],
    thomas: ['tom', 'tommy'],
    timothy: ['tim'],
    william: ['bill', 'billy', 'will'],
  }).flatMap(([full, short]) => short.map((s) => [s, full])),
);

/** Initials and honorifics dropped; the first real given name (in one form) and the family name, lower case. */
export const personKey = (firstName: string, lastName: string): string => {
  const written =
    firstName
      .toLowerCase()
      .replace(/\b(mr|mrs|ms|dr|prof)\.?\s*/g, '')
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z-]/g, ''))
      .filter((t) => t.length > 1)[0] ?? '';
  const given = GIVEN_NAME_FORM[written] ?? written;
  const family = lastName
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '')
    .replace(/[^a-z-]/g, '');
  return `${family}|${given}`;
};

/** A company name that reads as a person: two or three capitalised words, no legal form, no connective. */
export const looksLikePersonName = (name: string): boolean => {
  const words = name.trim().split(/\s+/);
  if (words.length < 2 || words.length > 3) return false;
  if (
    /\d|&|\b(and|of|the|group|partners|associates|holdings|capital|bank|trust|fund|systems|energy|power)\b/i.test(
      name,
    )
  )
    return false;
  if (LEGAL_SUFFIX.test(name.toLowerCase())) {
    LEGAL_SUFFIX.lastIndex = 0;
    return false;
  }
  LEGAL_SUFFIX.lastIndex = 0;
  return words.every((w) => /^[A-Z][a-z'’-]+\.?$|^[A-Z]\.$/.test(w));
};

/** Jaro-Winkler similarity in [0, 1]; 1 for identical strings. */
export const jaroWinkler = (a: string, b: string): number => {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatch = new Array<boolean>(a.length).fill(false);
  const bMatch = new Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (
      let j = Math.max(0, i - window);
      j < Math.min(b.length, i + window + 1);
      j += 1
    ) {
      if (bMatch[j] || a[i] !== b[j]) continue;
      aMatch[i] = true;
      bMatch[j] = true;
      matches += 1;
      break;
    }
  }
  if (matches === 0) return 0;
  let transpositions = 0,
    k = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!aMatch[i]) continue;
    while (!bMatch[k]) k += 1;
    if (a[i] !== b[k]) transpositions += 1;
    k += 1;
  }
  const jaro =
    (matches / a.length +
      matches / b.length +
      (matches - transpositions / 2) / matches) /
    3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] === b[prefix]) prefix += 1;
  return jaro + prefix * 0.1 * (1 - jaro);
};

const SERIES = /^([ivxlc]+|\d+|[a-z])$/;

/**
 * Keys close enough to be the same name mistyped: long enough to mean something, same start, nearly identical,
 * and not two members of a numbered series (Fund I and Fund II, SPV 1 and SPV 2) that differ only in the number.
 */
export const nearlySameKey = (a: string, b: string): boolean => {
  if (a.length < 6 || b.length < 6 || a[0] !== b[0] || jaroWinkler(a, b) < 0.93)
    return false;
  const ta = a.split(' '),
    tb = b.split(' ');
  const lastA = ta[ta.length - 1],
    lastB = tb[tb.length - 1];
  if (lastA !== lastB && (SERIES.test(lastA) || SERIES.test(lastB)))
    return false;
  return true;
};

export type Clusterable = { id: string; key: string };

/** Groups records whose keys are equal or nearly the same; singletons are dropped. Union-find, stable order. */
export const clusterByKey = <T extends Clusterable>(rows: T[]): T[][] => {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  const union = (x: string, y: string) => {
    const a = find(x),
      b = find(y);
    if (a !== b) parent.set(b, a);
  };
  const withKey = rows.filter((r) => r.key.length > 0);
  for (let i = 0; i < withKey.length; i += 1) {
    for (let j = i + 1; j < withKey.length; j += 1) {
      const a = withKey[i].key,
        b = withKey[j].key;
      if (a === b || nearlySameKey(a, b)) union(withKey[i].id, withKey[j].id);
    }
  }
  const groups = new Map<string, T[]>();
  for (const r of withKey) {
    const root = find(r.id);
    groups.set(root, [...(groups.get(root) ?? []), r]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
};
