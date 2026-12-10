import {
  type CompanyRecord,
  type CounterpartyRecords,
  type PersonRecord,
  placeholderReason,
} from 'src/consolidation/find-candidates.util';
import {
  clusterByKey,
  companyKey,
  nearlySameKey,
  personKey,
} from 'src/consolidation/name-key.util';

/** How a candidate matched the query, strongest first. */
export const MATCH_KINDS = [
  'exact_name',
  'same_key',
  'alias',
  'near_key',
  'name_contains',
  'domain',
] as const;
export type MatchKind = (typeof MATCH_KINDS)[number];
const STRONG: readonly MatchKind[] = ['exact_name', 'same_key', 'alias'];

export type Candidate = {
  kind: 'company' | 'person';
  id: string;
  name: string;
  domain: string | null;
  match: { kind: MatchKind; matchedText: string };
  contracts: { total: number; sample: { id: string; name: string }[] };
  /** What the documents called this party, when it differs from the record name. */
  aliases: string[];
  /** Other records the name keys say may be the same entity; a person decides, never this tool. */
  possiblySameAs: { id: string; name: string; contractsTotal: number }[];
  /** The record is one of the workspace's own entities (OUR_ENTITIES), so it is a party, not a counterparty. */
  ourEntity: boolean;
};

export type Resolution = {
  query: string;
  queryKey: string;
  /** single: one strong candidate and nothing it might be confused with; the caller may use its id. */
  resolution: 'none' | 'single' | 'ambiguous';
  candidates: Candidate[];
  contractsWithoutCounterparty: number;
};

const SAMPLE = 5;

const norm = (s: string) => s.normalize('NFKD').toLowerCase().trim();

/** `q` as whole words inside `text`, case-insensitive. */
const containsWords = (text: string, q: string): boolean => {
  if (!q) return false;
  const re = new RegExp(
    `(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`,
    'i',
  );
  return re.test(text);
};

const companyMatch = (
  c: CompanyRecord,
  q: string,
  qKey: string,
): Candidate['match'] | null => {
  if (norm(c.name) === q) return { kind: 'exact_name', matchedText: c.name };
  if (qKey && c.key === qKey) return { kind: 'same_key', matchedText: c.name };
  for (const a of c.aliases)
    if (norm(a) === q || (qKey && companyKey(a) === qKey))
      return { kind: 'alias', matchedText: a };
  if (qKey && nearlySameKey(c.key, qKey))
    return { kind: 'near_key', matchedText: c.name };
  if (containsWords(c.name, q) || (qKey && containsWords(c.key, qKey)))
    return { kind: 'name_contains', matchedText: c.name };
  for (const a of c.aliases)
    if (containsWords(a, q)) return { kind: 'name_contains', matchedText: a };
  if (c.domain && domainLabelIs(c.domain, q, qKey))
    return { kind: 'domain', matchedText: c.domain };
  return null;
};

/** The query is the domain's own label (ge in ge.com, seal-software in seal-software.co.uk), never a substring of one. */
const domainLabelIs = (domain: string, q: string, qKey: string): boolean => {
  const host = norm(domain)
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
  const labels = host.split('.').slice(0, -1);
  const wanted = new Set(
    [q, qKey].filter(Boolean).map((x) => x.replace(/[^a-z0-9]+/g, '-')),
  );
  return labels.some((l) => wanted.has(l) || wanted.has(l.replace(/-/g, '')));
};

const personMatch = (
  p: PersonRecord,
  q: string,
  qPersonKey: string,
  qInitialKey: string,
): Candidate['match'] | null => {
  if (norm(p.name) === q) return { kind: 'exact_name', matchedText: p.name };
  if (qPersonKey && p.key === qPersonKey)
    return { kind: 'same_key', matchedText: p.name };
  // Dan and Daniel Springer: same surname, same initial, as the linking pass and the status rule read names.
  if (qInitialKey && initialKey(p.name) === qInitialKey)
    return { kind: 'near_key', matchedText: p.name };
  if (containsWords(p.name, q))
    return { kind: 'name_contains', matchedText: p.name };
  return null;
};

/** Surname and first initial of a two-or-more-word name, lower case; empty for anything else. */
const initialKey = (name: string): string => {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return '';
  return `${words[words.length - 1].toLowerCase().replace(/[^a-z-]/g, '')}|${words[0][0].toLowerCase()}`;
};

const rank = (a: Candidate, b: Candidate) =>
  MATCH_KINDS.indexOf(a.match.kind) - MATCH_KINDS.indexOf(b.match.kind) ||
  b.contracts.total - a.contracts.total ||
  a.name.localeCompare(b.name);

/**
 * Who a name might refer to among the workspace's counterparties. Pure: given the records, returns every record
 * the name could mean, how it matched, the contracts behind it and the records it might be confused with. It
 * never chooses: `single` is a statement that there was nothing to choose between.
 */
export const resolveCounterparty = (
  records: CounterpartyRecords,
  query: string,
  limit = 10,
  ourEntities: readonly string[] = [],
): Resolution => {
  const ourKeys = new Set(ourEntities.map(companyKey).filter(Boolean));
  const q = norm(query).replace(/\s+/g, ' ');
  const qKey = companyKey(query);
  const words = query.trim().split(/\s+/);
  const qPersonKey =
    words.length >= 2
      ? personKey(words.slice(0, -1).join(' '), words[words.length - 1])
      : '';
  const qInitialKey = initialKey(query);

  const real = records.companyRecords.filter(
    (c) => !placeholderReason(c.name, c.domain),
  );
  const clusterOf = new Map<string, CompanyRecord[]>();
  for (const group of clusterByKey(real))
    for (const r of group) clusterOf.set(r.id, group);

  const candidates: Candidate[] = [];
  for (const c of real) {
    const match = companyMatch(c, q, qKey);
    if (!match) continue;
    candidates.push({
      kind: 'company',
      id: c.id,
      name: c.name,
      domain: c.domain,
      match,
      contracts: {
        total: c.contracts.length,
        sample: c.contracts.slice(0, SAMPLE),
      },
      aliases: c.aliases,
      ourEntity: ourKeys.has(c.key),
      possiblySameAs: (clusterOf.get(c.id) ?? [])
        .filter((o) => o.id !== c.id)
        .map((o) => ({
          id: o.id,
          name: o.name,
          contractsTotal: o.contracts.length,
        })),
    });
  }
  for (const p of records.personRecords) {
    const match = personMatch(p, q, qPersonKey, qInitialKey);
    if (!match) continue;
    candidates.push({
      kind: 'person',
      id: p.id,
      name: p.name,
      domain: null,
      match,
      contracts: {
        total: p.contracts.length,
        sample: p.contracts.slice(0, SAMPLE),
      },
      aliases: [],
      ourEntity: false,
      possiblySameAs: [],
    });
  }
  candidates.sort(rank);
  const kept = candidates.slice(0, Math.max(1, limit));

  const strong = kept.filter((c) => STRONG.includes(c.match.kind));
  const resolution: Resolution['resolution'] =
    kept.length === 0
      ? 'none'
      : kept.length === 1 &&
          strong.length === 1 &&
          kept[0].possiblySameAs.length === 0
        ? 'single'
        : 'ambiguous';

  return {
    query,
    queryKey: qKey,
    resolution,
    candidates: kept,
    contractsWithoutCounterparty: records.contractRows.filter(
      (c) => !c.counterpartyId && !c.counterpartyContactId,
    ).length,
  };
};
