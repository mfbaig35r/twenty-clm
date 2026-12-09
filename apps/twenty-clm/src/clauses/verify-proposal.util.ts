import { parseDate } from 'src/utils/parse-date.util';
import { type ExtractableField } from 'src/extraction/types';
import { normaliseText } from 'src/utils/normalise-text.util';

export type ClauseFact = {
  entityType: string;
  value: string;
  normalizedValue: string;
};
export type Verification = 'VERIFIED' | 'UNVERIFIED' | 'NOT_CHECKED';

const VERIFICATIONS: readonly Verification[] = [
  'VERIFIED',
  'UNVERIFIED',
  'NOT_CHECKED',
];

/** A stored verification as its type; anything unknown or missing counts as not checked. */
export const asVerification = (
  value: string | null | undefined,
): Verification => VERIFICATIONS.find((v) => v === value) ?? 'NOT_CHECKED';

/**
 * Does the proposed value appear among the facts the rules read from the cited clause? Dates, durations, amounts
 * and governing law can be checked; a title, a type or a boolean cannot, and say so rather than pretend.
 */
export const verifyAgainstFacts = (
  field: ExtractableField,
  value: string,
  facts: ClauseFact[],
  clauseText = '',
): Verification => {
  const v = value.trim();
  switch (field) {
    case 'effectiveDate':
    case 'endDate': {
      const iso = parseDate(v);
      return iso &&
        facts.some((f) => f.entityType === 'DATE' && f.normalizedValue === iso)
        ? 'VERIFIED'
        : 'UNVERIFIED';
    }
    case 'noticePeriodDays': {
      const n = Number(v.replace(/[^\d.]/g, ''));
      const ok = facts.some(
        (f) =>
          f.entityType === 'DURATION' &&
          (f.normalizedValue === `${n} day${n === 1 ? '' : 's'}` ||
            (n % 30 === 0 &&
              f.normalizedValue ===
                `${n / 30} month${n / 30 === 1 ? '' : 's'}`)),
      );
      return ok ? 'VERIFIED' : 'UNVERIFIED';
    }
    case 'governingLaw': {
      if (
        facts.some(
          (f) =>
            f.entityType === 'GOVERNING_LAW' &&
            (normaliseText(f.normalizedValue).includes(normaliseText(v)) ||
              normaliseText(v).includes(normaliseText(f.normalizedValue))),
        )
      )
        return 'VERIFIED';
      // No fact, but the cited clause is a governing-law clause that names the jurisdiction: the text itself is the evidence.
      return /\bgovern/i.test(clauseText) &&
        normaliseText(clauseText).includes(
          normaliseText(v).replace(
            /^(the )?(state|commonwealth|province) of /,
            '',
          ),
        )
        ? 'VERIFIED'
        : 'UNVERIFIED';
    }
    case 'value': {
      const amount = Number(
        (v.match(/[\d,]+(?:\.\d+)?/)?.[0] ?? '').replace(/,/g, ''),
      );
      return Number.isFinite(amount) &&
        facts.some(
          (f) =>
            f.entityType === 'AMOUNT' &&
            Number(f.normalizedValue.split(' ')[1]) === amount,
        )
        ? 'VERIFIED'
        : 'UNVERIFIED';
    }
    case 'counterpartyName':
      return facts.some(
        (f) =>
          f.entityType === 'PARTY' &&
          normaliseText(f.normalizedValue) === normaliseText(v),
      ) || normaliseText(clauseText).includes(normaliseText(v))
        ? 'VERIFIED'
        : 'UNVERIFIED';
    case 'name':
      return clauseText &&
        normaliseText(clauseText).includes(
          normaliseText(v).replace(/\s*\(.*\)$/, ''),
        )
        ? 'VERIFIED'
        : 'NOT_CHECKED';
    case 'contractType':
    case 'autoRenew':
      return 'NOT_CHECKED';
  }
};

/** Our own side, from the OUR_ENTITIES setting: names and aliases, normalised for matching unless `keepCase` asks for them as written. */
export const parseOurEntities = (
  setting: string | undefined,
  options: { keepCase?: boolean } = {},
): string[] =>
  (setting ?? '')
    .split('|')
    .map((s) => normaliseText(s, options))
    .filter((s) => s.length > 1);

const matchesOurs = (name: string, aliases: string[], ours: string[]) => {
  const candidates = [name, ...aliases].map((s) => normaliseText(s));
  return ours.some((o) =>
    candidates.some(
      (c) =>
        c === o ||
        c.startsWith(`${o} `) ||
        c.startsWith(`${o},`) ||
        o.startsWith(`${c} `),
    ),
  );
};

/**
 * Roles a party can hold without being the other side of the bargain: a shareholders' representative, an escrow
 * or administrative agent, a trustee, a guarantor, a parent joining for one section. Such a party is the
 * counterparty only when nobody else is.
 */
export const ANCILLARY_ROLE =
  /\b(representative|agent|trustee|escrow|custodian|guarantor|witness|counsel|arranger|bookrunner|collateral|administrative|paying|transfer|depositary|notary|observer|affiliate|subsidiar\w*|parent|intervening|acknowledg\w*)\b/i;

/**
 * The counterparty is the signatory that is not us. When the document names several, the principal (the company
 * being bought, the landlord, the lender) beats a party whose role is ancillary. Null when we are not configured,
 * not present, or everyone is us.
 */
export const counterpartyByElimination = (
  parties: { name: string; aliases: string[]; role?: string }[],
  ours: string[],
): { name: string } | null => {
  if (ours.length === 0 || parties.length === 0) return null;
  const us = parties.filter((p) => matchesOurs(p.name, p.aliases, ours));
  const others = parties.filter((p) => !us.includes(p));
  if (us.length === 0 || others.length === 0) return null;
  const principal = others.find((p) => !ANCILLARY_ROLE.test(p.role ?? ''));
  return { name: (principal ?? others[0]).name };
};

/** When several clauses share a path (exhibits restart numbering), the one that contains the quote is the one cited; else the first with facts. */
export const pickCitedClause = <T extends { text: string; factCount: number }>(
  candidates: T[],
  quote: string,
): T | undefined => {
  if (candidates.length <= 1) return candidates[0];
  const needle = normaliseText(quote).slice(0, 120);
  return (
    (needle.length >= 12
      ? candidates.find((c) => normaliseText(c.text).includes(needle))
      : undefined) ??
    candidates.find((c) => c.factCount > 0) ??
    candidates[0]
  );
};

/** Names compare without trailing punctuation or case: "Wells Fargo Equipment Finance, Inc" is "Wells Fargo Equipment Finance, Inc.". */
export const sameValue = (a: string, b: string): boolean =>
  a
    .replace(/\s+/g, ' ')
    .replace(/[.,;\s]+$/g, '')
    .trim()
    .toLowerCase() ===
  b
    .replace(/\s+/g, ' ')
    .replace(/[.,;\s]+$/g, '')
    .trim()
    .toLowerCase();
