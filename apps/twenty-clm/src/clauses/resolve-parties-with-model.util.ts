import { normalisePartyName } from 'src/clauses/extract-entities.util';
import { type Complete } from 'src/model/complete.type';
import { PARTIES_PROMPT } from 'src/prompts/parties.prompt';

/**
 * Who the parties are, from the opening of the document, by the configured model. Canonical legal name, the
 * role the contract itself gives the party, every surface form the text uses, and whether the party signs.
 * Pure apart from the `complete` call. The rules in extract-entities remain the fallback when no model is set.
 */
export type ResolvedParty = {
  canonicalName: string;
  role: string;
  surfaceForms: string[];
  isCounterparty: boolean;
};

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
    const p = item as {
      canonicalName?: unknown;
      role?: unknown;
      surfaceForms?: unknown;
      isCounterparty?: unknown;
    };
    if (
      typeof p.canonicalName !== 'string' ||
      p.canonicalName.trim().length < 2
    )
      return [];
    const canonicalName = normalisePartyName(p.canonicalName);
    const key = canonicalName.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    const role =
      typeof p.role === 'string'
        ? p.role
            .trim()
            .toLowerCase()
            .replace(/^the\s+/, '')
            .slice(0, 60)
        : '';
    const surfaceForms = Array.isArray(p.surfaceForms)
      ? [
          ...new Set(
            p.surfaceForms
              .filter(
                (f): f is string =>
                  typeof f === 'string' && f.trim().length > 0,
              )
              .map((f) => f.trim()),
          ),
        ].slice(0, 12)
      : [];
    return [
      {
        canonicalName,
        role,
        surfaceForms,
        isCounterparty: p.isCounterparty !== false,
      },
    ];
  });
};

/** The opening to show the model: at most `max` characters. */
export const openingText = (
  clauses: {
    ordinal: number | null;
    clausePath: string;
    clauseType: string;
    text: string;
  }[],
  max = 6000,
  signatureMax = 1500,
): string => {
  const ordered = [...clauses].sort(
    (a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0),
  );
  // Front matter first, then the clauses that follow it until the budget is spent: a securities legend or a cover
  // page at path 0 must not hide the preamble that comes two clauses later.
  const front = ordered.filter(
    (c) =>
      c.clausePath === '0' ||
      c.clausePath.startsWith('0.') ||
      c.clauseType === 'PARTIES' ||
      c.clauseType === 'RECITALS',
  );
  const rest = ordered.filter((c) => !front.includes(c));
  let out = '';
  for (const c of [...front, ...rest]) {
    if (out.length + c.text.length > max) {
      out += c.text.slice(0, Math.max(0, max - out.length));
      break;
    }
    out += `${c.text}\n\n`;
  }
  // The signature block, when there is one, says who actually signed or countersigned.
  const signatures = ordered
    .filter((c) => c.clauseType === 'SIGNATURES')
    .map((c) => c.text)
    .join('\n');
  if (signatures.trim())
    out += `\n\n[signature block]\n${signatures.slice(0, signatureMax)}`;
  return out.trim();
};

export const resolvePartiesWithModel = async (
  opening: string,
  complete: Complete,
): Promise<ResolvedParty[]> => {
  if (opening.replace(/\s+/g, ' ').length < 40) return [];
  return parseParties(await complete(PARTIES_PROMPT.system, opening));
};
