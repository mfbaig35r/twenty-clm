import { normalizePartyName } from 'src/clauses/extract-entities.util';
import { type Complete } from 'src/clauses/type-clauses-with-model.util';

/**
 * Who the parties are, from the opening of the document, by the configured model. Canonical legal name, the
 * role the contract itself gives the party, every surface form the text uses, and whether the party signs.
 * Pure apart from the `complete` call. The rules in extract-entities remain the fallback when no model is set.
 */
export type ResolvedParty = { canonicalName: string; role: string; surfaceForms: string[]; isCounterparty: boolean };

export const PARTIES_SYSTEM = `You read the opening of a contract (title, preamble, recitals, sometimes the first clause) for a legal team and identify each distinct PARTY and how the document refers to it.

Return ONLY a JSON object: {"parties": [{"canonicalName": string, "role": string, "surfaceForms": [string], "isCounterparty": boolean}]}

For each party:
- canonicalName: the full legal name as written, keeping "Inc.", "LLC", "Ltd.", "L.P." as written. Do not abbreviate or change case except to fix shouting capitals ("PLUG POWER INC." becomes "Plug Power Inc.").
- role: the defined term the document itself uses for the party, lower case ("supplier", "lessee", "purchaser", "company", "executive", "lender"). If the document gives none, a short role from context.
- surfaceForms: every distinct way the text refers to the party: the full name, any shorter name, the defined term, and "the <Term>". No possessives.
- isCounterparty: true when the party signs this document; false for affiliates, guarantors mentioned in passing, governmental bodies and other referenced entities.

Rules. One entry per party: a formal name and its defined term are the same party. A typical two-party agreement returns two counterparties; a unilateral document (an option grant, a guaranty, a notice) may return one. In a letter agreement the parties are the sender and the addressee who countersigns; copy recipients are not parties. A class of unnamed persons ("each Additional Project Company party hereto from time to time", "the Holders") is not a party; return only named persons and legal entities. Never invent a party that is not in the text. Never return the drafter's firm, a notary, a witness, an escrow or title agent, or a copied recipient as a party.`;

/** Model replies are text; keep well-formed parties with a name, dropping duplicates by name. */
export const parseParties = (reply: string): ResolvedParty[] => {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  const list = (parsed as { parties?: unknown }).parties;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list.flatMap((item) => {
    const p = item as { canonicalName?: unknown; role?: unknown; surfaceForms?: unknown; isCounterparty?: unknown };
    if (typeof p.canonicalName !== 'string' || p.canonicalName.trim().length < 2) return [];
    const canonicalName = normalizePartyName(p.canonicalName);
    const key = canonicalName.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    const role = typeof p.role === 'string' ? p.role.trim().toLowerCase().replace(/^the\s+/, '').slice(0, 60) : '';
    const surfaceForms = Array.isArray(p.surfaceForms) ? [...new Set(p.surfaceForms.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).map((f) => f.trim()))].slice(0, 12) : [];
    return [{ canonicalName, role, surfaceForms, isCounterparty: p.isCounterparty !== false }];
  });
};

/** The opening to show the model: at most `max` characters. */
export const openingText = (clauses: { ordinal: number | null; clausePath: string; clauseType: string; text: string }[], max = 6000): string => {
  const ordered = [...clauses].sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0));
  // Front matter first, then the clauses that follow it until the budget is spent: a securities legend or a cover
  // page at path 0 must not hide the preamble that comes two clauses later.
  const front = ordered.filter((c) => c.clausePath === '0' || c.clausePath.startsWith('0.') || c.clauseType === 'PARTIES' || c.clauseType === 'RECITALS');
  const rest = ordered.filter((c) => !front.includes(c));
  let out = '';
  for (const c of [...front, ...rest]) {
    if (out.length + c.text.length > max) { out += c.text.slice(0, Math.max(0, max - out.length)); break; }
    out += `${c.text}\n\n`;
  }
  return out.trim();
};

export const resolvePartiesWithModel = async (opening: string, complete: Complete): Promise<ResolvedParty[]> => {
  if (opening.replace(/\s+/g, ' ').length < 40) return [];
  return parseParties(await complete(PARTIES_SYSTEM, opening));
};
