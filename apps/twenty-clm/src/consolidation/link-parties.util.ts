import { companyKey, nearlySameKey } from 'src/consolidation/name-key.util';
import {
  isPlaceholderName,
  looksLikePerson,
} from 'src/extraction/counterparty-sanity.util';

export type PartyFact = { value: string; role: string };
export type UnlinkedContract = {
  id: string;
  name: string;
  parties: PartyFact[];
};
export type KnownPerson = { id: string; firstName: string; lastName: string };
export type KnownCompany = { id: string; name: string };

export type LinkDecision = {
  contractId: string;
  contract: string;
  action: 'link_person' | 'link_company' | 'none' | 'ambiguous';
  /** The party as the document wrote it. */
  party: string | null;
  /** An existing record to point at, or null when one would be created. */
  existingId: string | null;
  reason: string;
  candidates: string[];
};

/** "Inhi Cho Suh" -> given "Inhi Cho", family "Suh"; a suffix such as Jr. is dropped. */
export const splitPersonName = (
  name: string,
): { firstName: string; lastName: string } => {
  const words = name
    .replace(/,?\s+(jr|sr|ii|iii|iv)\.?$/i, '')
    .trim()
    .split(/\s+/);
  return {
    firstName: words.slice(0, -1).join(' '),
    lastName: words[words.length - 1] ?? '',
  };
};

/** Surname and first initial, lower case: Steve and Stephen Shute are one key, as the status rule reads them. */
export const personMatchKey = (firstName: string, lastName: string): string =>
  `${lastName.toLowerCase().replace(/[^a-z-]/g, '')}|${(firstName.trim()[0] ?? '').toLowerCase()}`;

/**
 * For each contract that records no counterparty, who the documents say the other side is. A single natural
 * person becomes the counterparty contact; a single company becomes the counterparty; our own entities, role
 * words and blanks are not parties; more than one candidate is reported, never chosen. Pure.
 */
export const planPartyLinks = (
  contracts: readonly UnlinkedContract[],
  ourEntities: readonly string[],
  people: readonly KnownPerson[],
  companies: readonly KnownCompany[],
): LinkDecision[] => {
  const ourKeys = ourEntities.map(companyKey).filter(Boolean);
  // "DocuSign, lnc." with a lower-case L is still us: a near key counts, as it does for duplicate detection.
  const isOurs = (key: string) =>
    ourKeys.some((k) => k === key || nearlySameKey(k, key));
  const personByKey = new Map(
    people.map((p) => [personMatchKey(p.firstName, p.lastName), p.id]),
  );
  const companyByKey = new Map(
    companies.map((c) => [companyKey(c.name), c.id]),
  );

  return contracts.map((c) => {
    const seenPeople = new Map<string, string>();
    const seenCompanies = new Map<string, string>();
    for (const { value, role } of c.parties) {
      const name = value.replace(/\s+/g, ' ').trim();
      if (!name || isPlaceholderName(name) || isOurs(companyKey(name)))
        continue;
      if (looksLikePerson(name, role)) {
        const { firstName, lastName } = splitPersonName(name);
        if (!firstName || !lastName) continue; // a lone first name or role word is not a person record
        const key = personMatchKey(firstName, lastName);
        if (!seenPeople.has(key)) seenPeople.set(key, name);
      } else {
        const key = companyKey(name);
        if (key && !seenCompanies.has(key)) seenCompanies.set(key, name);
      }
    }
    const base = { contractId: c.id, contract: c.name };
    const candidates = [...seenPeople.values(), ...seenCompanies.values()];
    if (seenPeople.size === 1 && seenCompanies.size === 0) {
      const [key, name] = [...seenPeople.entries()][0];
      return {
        ...base,
        action: 'link_person',
        party: name,
        existingId: personByKey.get(key) ?? null,
        reason: personByKey.get(key)
          ? 'one person named; a Person with this surname and initial exists'
          : 'one person named; no matching Person, one would be created',
        candidates,
      };
    }
    if (seenCompanies.size === 1 && seenPeople.size === 0) {
      const [key, name] = [...seenCompanies.entries()][0];
      return {
        ...base,
        action: 'link_company',
        party: name,
        existingId: companyByKey.get(key) ?? null,
        reason: companyByKey.get(key)
          ? 'one company named; a Company with this name key exists'
          : 'one company named; no matching Company, one would be created',
        candidates,
      };
    }
    if (candidates.length === 0)
      return {
        ...base,
        action: 'none',
        party: null,
        existingId: null,
        reason:
          'the documents name no other party (a plan, a policy or a blank form)',
        candidates,
      };
    return {
      ...base,
      action: 'ambiguous',
      party: null,
      existingId: null,
      reason: `${candidates.length} parties named; a person decides`,
      candidates,
    };
  });
};
