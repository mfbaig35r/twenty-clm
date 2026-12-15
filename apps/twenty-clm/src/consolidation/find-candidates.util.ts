import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  clusterByKey,
  companyKey,
  looksLikePersonName,
  personKey,
} from 'src/consolidation/name-key.util';
import { isPlaceholderName } from 'src/extraction/counterparty-sanity.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';

export type ContractRef = { id: string; name: string };

export type CandidateRecord = {
  id: string;
  name: string;
  domain: string | null;
  createdAt: string;
  contracts: ContractRef[];
  /** Names the documents used for this party, from the PARTY facts of its contracts. */
  aliases: string[];
};

export type Cluster = {
  kind: 'company' | 'person';
  key: string;
  suggestedWinnerId: string;
  records: CandidateRecord[];
};
export type CompanyIsPerson = {
  company: CandidateRecord;
  person: CandidateRecord;
};
export type Placeholder = { record: CandidateRecord; reason: string };
export type CompanyRecord = CandidateRecord & { key: string };
export type PersonRecord = CandidateRecord & {
  key: string;
  companyId: string | null;
};
export type CounterpartyRecords = {
  companyRecords: CompanyRecord[];
  personRecords: PersonRecord[];
  /** Every contract, with who it points at; the ones pointing at nobody are invisible to name resolution. */
  contractRows: {
    id: string;
    name?: string | null;
    counterpartyId?: string | null;
    counterpartyContactId?: string | null;
  }[];
};

export type Candidates = {
  companies: Cluster[];
  people: Cluster[];
  companiesThatArePeople: CompanyIsPerson[];
  placeholders: Placeholder[];
  counts: { companies: number; people: number; contracts: number };
};

/** The record most worth keeping: most contracts, then a domain, then the oldest. */
const suggestWinner = (records: CandidateRecord[]): string =>
  [...records].sort(
    (a, b) =>
      b.contracts.length - a.contracts.length ||
      Number(Boolean(b.domain)) - Number(Boolean(a.domain)) ||
      a.createdAt.localeCompare(b.createdAt),
  )[0].id;

export const placeholderReason = (
  name: string,
  domain: string | null,
): string | null => {
  if (isPlaceholderName(name)) return 'a role or blank, not a name';
  if (/\b(and the company|or any affiliate|and the corporation)\b/i.test(name))
    return 'a phrase from a clause, not a party';
  if (/^[A-Z]{2,5}$/.test(name.trim()) && !domain)
    return 'an abbreviation with no domain; the full name is probably another record';
  return null;
};

/**
 * Every Company and Person with the contracts that point at them and what the documents called them. Reads in the
 * caller's context by default, so Twenty's object and row rules decide what a member can see. Shared by the
 * duplicate finder and by counterparty resolution; writes nothing.
 */
export const loadCounterpartyRecords = async (
  client: CoreApiClient = new CoreApiClient(),
): Promise<CounterpartyRecords> => {
  const [
    { companies },
    { people },
    { contracts },
    { documentVersions },
    { documentEntities },
  ] = await Promise.all([
    pageAll((after) =>
      client
        .query({
          companies: {
            __args: {
              first: PAGE,
              after,
              orderBy: [{ createdAt: 'AscNullsLast' }],
            },
            edges: {
              node: {
                id: true,
                name: true,
                createdAt: true,
                domainName: { primaryLinkUrl: true },
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.companies),
    ).then((edges) => ({ companies: { edges } })),
    pageAll((after) =>
      client
        .query({
          people: {
            __args: {
              first: PAGE,
              after,
              orderBy: [{ createdAt: 'AscNullsLast' }],
            },
            edges: {
              node: {
                id: true,
                createdAt: true,
                name: { firstName: true, lastName: true },
                companyId: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.people),
    ).then((edges) => ({ people: { edges } })),
    pageAll((after) =>
      client
        .query({
          contracts: {
            __args: { first: PAGE, after },
            edges: {
              node: {
                id: true,
                name: true,
                counterpartyId: true,
                counterpartyContactId: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.contracts),
    ).then((edges) => ({ contracts: { edges } })),
    pageAll((after) =>
      client
        .query({
          documentVersions: {
            __args: { first: PAGE, after },
            edges: { node: { id: true, contractId: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentVersions),
    ).then((edges) => ({ documentVersions: { edges } })),
    pageAll((after) =>
      client
        .query({
          documentEntities: {
            __args: {
              filter: { entityType: { eq: 'PARTY' } },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                documentVersionId: true,
                normalizedValue: true,
                value: true,
                otherNames: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEntities),
    ).then((edges) => ({ documentEntities: { edges } })),
  ]);
  const contractRows = (contracts?.edges ?? []).map((e) => e.node);
  const versionContract = new Map(
    (documentVersions?.edges ?? []).map((e) => [
      e.node.id,
      e.node.contractId ?? '',
    ]),
  );
  // What each contract's documents called its parties: party name -> aliases, per contract.
  const partyAliasesByContract = new Map<
    string,
    { name: string; aliases: string[] }[]
  >();
  for (const { node } of documentEntities?.edges ?? []) {
    const contractId = versionContract.get(node.documentVersionId ?? '') ?? '';
    if (!contractId) continue;
    partyAliasesByContract.set(contractId, [
      ...(partyAliasesByContract.get(contractId) ?? []),
      {
        name: node.normalizedValue || node.value || '',
        aliases: (node.otherNames ?? []).filter((a) => typeof a === 'string'),
      },
    ]);
  }
  const aliasesFor = (name: string, contractIds: string[]): string[] => {
    const key = companyKey(name);
    const out = new Set<string>();
    for (const id of contractIds)
      for (const p of partyAliasesByContract.get(id) ?? [])
        if (companyKey(p.name) === key)
          for (const a of p.aliases)
            if (!/^(the )?part(y|ies)$/i.test(a) && a !== name) out.add(a);
    return [...out].slice(0, 8);
  };

  const byCounterparty = new Map<string, ContractRef[]>();
  const byContact = new Map<string, ContractRef[]>();
  for (const c of contractRows) {
    if (c.counterpartyId)
      byCounterparty.set(c.counterpartyId, [
        ...(byCounterparty.get(c.counterpartyId) ?? []),
        { id: c.id, name: c.name ?? '' },
      ]);
    if (c.counterpartyContactId)
      byContact.set(c.counterpartyContactId, [
        ...(byContact.get(c.counterpartyContactId) ?? []),
        { id: c.id, name: c.name ?? '' },
      ]);
  }

  const companyRecords = (companies?.edges ?? []).map((e) => {
    const own = byCounterparty.get(e.node.id) ?? [];
    return {
      id: e.node.id,
      name: e.node.name ?? '',
      domain: e.node.domainName?.primaryLinkUrl || null,
      createdAt: e.node.createdAt ?? '',
      contracts: own,
      aliases: aliasesFor(
        e.node.name ?? '',
        own.map((c) => c.id),
      ),
      key: companyKey(e.node.name ?? ''),
    };
  });
  const personRecords = (people?.edges ?? []).map((e) => {
    const first = e.node.name?.firstName ?? '',
      last = e.node.name?.lastName ?? '';
    const own = byContact.get(e.node.id) ?? [];
    return {
      id: e.node.id,
      name: `${first} ${last}`.trim(),
      domain: null,
      createdAt: e.node.createdAt ?? '',
      contracts: own,
      aliases: [],
      key: last ? personKey(first, last) : '',
      companyId: e.node.companyId ?? null,
    };
  });

  return { companyRecords, personRecords, contractRows };
};

/**
 * Candidate merges across the workspace's Companies and People, with the evidence a person needs to decide:
 * which contracts point at each record and what the documents called the party. Reads everything, writes nothing.
 * Reads run in the caller's context by default, so Twenty's object and row rules decide what a member can see.
 */
export const findCandidates = async (
  client: CoreApiClient = new CoreApiClient(),
): Promise<Candidates> => {
  const { companyRecords, personRecords, contractRows } =
    await loadCounterpartyRecords(client);
  // Only clusters that touch a contract matter to a CLM; Twenty's own duplicate detection covers the rest.
  const touches = (records: { contracts: ContractRef[] }[]) =>
    records.some((r) => r.contracts.length > 0);
  const strip = ({
    key: _key,
    ...rest
  }: (typeof companyRecords)[number]): CandidateRecord => rest;
  // A placeholder is listed for removal, never offered as a merge partner.
  const realCompanies = companyRecords.filter(
    (c) => !placeholderReason(c.name, c.domain),
  );
  const companyClusters: Cluster[] = clusterByKey(realCompanies)
    .filter(touches)
    .map((g) => ({
      kind: 'company',
      key: g[0].key,
      suggestedWinnerId: suggestWinner(g),
      records: g.map(strip),
    }));
  const peopleClusters: Cluster[] = clusterByKey(personRecords)
    .filter(touches)
    .map((g) => ({
      kind: 'person',
      key: g[0].key,
      suggestedWinnerId: suggestWinner(g),
      records: g.map(({ key: _key, companyId: _c, ...rest }) => rest),
    }));

  const personByKey = new Map<string, (typeof personRecords)[number]>();
  for (const p of personRecords)
    if (p.key && !personByKey.has(p.key)) personByKey.set(p.key, p);
  const companiesThatArePeople: CompanyIsPerson[] = [];
  const placeholders: Placeholder[] = [];
  for (const c of companyRecords) {
    if (c.contracts.length === 0 && c.createdAt < '2026-01-01') continue; // untouched seed data
    const reason = placeholderReason(c.name, c.domain);
    if (reason) {
      placeholders.push({ record: strip(c), reason });
      continue;
    }
    if (!looksLikePersonName(c.name)) continue;
    const words = c.name.trim().split(/\s+/);
    const match = personByKey.get(
      personKey(words.slice(0, -1).join(' '), words[words.length - 1]),
    );
    if (match)
      companiesThatArePeople.push({
        company: strip(c),
        person: {
          id: match.id,
          name: match.name,
          domain: null,
          createdAt: match.createdAt,
          contracts: match.contracts,
          aliases: [],
        },
      });
  }
  return {
    companies: companyClusters,
    people: peopleClusters,
    companiesThatArePeople,
    placeholders,
    counts: {
      companies: companyRecords.length,
      people: personRecords.length,
      contracts: contractRows.length,
    },
  };
};
