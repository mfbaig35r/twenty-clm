import { type Complete } from 'src/clauses/type-clauses-with-model.util';

/**
 * Obligations read from a version's clauses by the model: who must do what, to whom, when. Pure apart from
 * `complete`. Each obligation cites its clause; the caller writes them as proposed Obligation records a person
 * accepts or dismisses. The model sees clause summaries and excerpts, with the parties and their roles.
 */
export type ObligationClause = {
  clausePath: string;
  heading: string | null;
  subject: string | null;
  summary: string | null;
  text: string;
  clauseType: string;
};
export type ObligationParty = { name: string; role: string };
export type ObligationKind =
  'PAYMENT' | 'DELIVERABLE' | 'REPORTING' | 'RENEWAL_NOTICE' | 'OTHER';
export type ObligationRecurrence =
  'NONE' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY';
export type ProposedObligation = {
  clausePath: string;
  obligor: string;
  obligee: string;
  what: string;
  kind: ObligationKind;
  trigger: string;
  dueDate: string | null;
  recurrence: ObligationRecurrence;
  reciprocal: boolean;
  confidence: number;
};

export const OBLIGATIONS_SYSTEM = `You read a contract's clauses for a legal operations team and list the OBLIGATIONS they create: things a party must do, pay, deliver, report or refrain from, that someone will need to track.

Return ONLY a JSON object: {"obligations": [ {...}, ... ]} where each item is
{"clausePath": the path of the clause the obligation comes from, exactly as given,
 "obligor": the party that owes it, by its role or defined term as the document uses it ("Lessee", "Supplier", "the Company"),
 "obligee": the party it is owed to, the same way, or "" when none,
 "what": one short imperative phrase, at most 15 words, naming the duty with its figure ("Pay rent monthly in advance", "Maintain USD 5,000,000 liability insurance", "Deliver audited accounts within 90 days of year end"),
 "kind": PAYMENT (money changes hands), DELIVERABLE (a thing or service is provided), REPORTING (information, notices, certificates, audits), RENEWAL_NOTICE (a notice tied to term, renewal or termination), OTHER (a covenant, a restriction, a standard to keep),
 "trigger": when it falls due, in the document's words ("within thirty (30) days of invoice", "on each anniversary of the Effective Date", "at Closing"), or "",
 "dueDate": YYYY-MM-DD only when the document states an absolute date for it, else null,
 "recurrence": NONE, MONTHLY, QUARTERLY or ANNUALLY,
 "reciprocal": true when both parties owe the same duty to each other,
 "confidence": number 0-1}

Rules. List obligations a team would track, not every sentence: a mutual confidentiality duty is one item, a 40-item closing checklist is a handful of items. Skip definitions, recitals, representations about the past, boilerplate (severability, counterparts, entire agreement) and the signature block. Also skip the mechanics of dispute resolution (who appoints an arbitrator, where hearings sit), plan administration and the issuer's internal procedures, acknowledgements, and general duties to comply with law or policy, unless a specific act, figure or date is required of a party; an operations team tracks payments, deliveries, notices, reports and covenants with teeth, not procedure. Use only clause paths you were given. Prefer the clause that creates the duty over one that merely mentions it. Never invent a figure, a date or a party.`;

const STOP = new Set([
  'the',
  'a',
  'an',
  'of',
  'to',
  'in',
  'and',
  'or',
  'for',
  'on',
  'by',
  'with',
  'at',
  'as',
  'its',
  'any',
  'all',
  'each',
  'such',
]);
const tokens = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9%$.]+/)
      .filter((w) => w.length > 1 && !STOP.has(w)),
  );
/** Share of the shorter phrase's words that appear in the other. */
export const wordOverlap = (a: string, b: string): number => {
  const ta = tokens(a),
    tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  const [small, large] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  let hit = 0;
  for (const w of small) if (large.has(w)) hit += 1;
  return hit / small.size;
};

const KINDS = new Set<ObligationKind>([
  'PAYMENT',
  'DELIVERABLE',
  'REPORTING',
  'RENEWAL_NOTICE',
  'OTHER',
]);
const RECURRENCES = new Set<ObligationRecurrence>([
  'NONE',
  'MONTHLY',
  'QUARTERLY',
  'ANNUALLY',
]);

export const parseObligations = (
  reply: string,
  knownPaths: Set<string>,
): ProposedObligation[] => {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  let parsed: { obligations?: unknown };
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed.obligations)) return [];
  const out: ProposedObligation[] = [];
  const seen = new Set<string>();
  for (const item of parsed.obligations) {
    const o = item as Record<string, unknown>;
    const clausePath =
      typeof o.clausePath === 'string'
        ? (o.clausePath.match(/[0-9][0-9A-Za-z.]*/)?.[0] ?? '')
        : '';
    const what =
      typeof o.what === 'string'
        ? o.what
            .replace(/\s+/g, ' ')
            .replace(/[.\s]+$/, '')
            .trim()
        : '';
    if (!knownPaths.has(clausePath) || what.length < 4) continue;
    const key = `${clausePath}|${what.toLowerCase()}`;
    if (seen.has(key)) continue;
    // "Pay Rent monthly in advance" and "Pay scheduled Rent monthly in advance in same-day funds" from one clause are one duty.
    if (
      out.some(
        (prev) =>
          prev.clausePath === clausePath && wordOverlap(prev.what, what) >= 0.6,
      )
    )
      continue;
    seen.add(key);
    const dueDate =
      typeof o.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.dueDate)
        ? o.dueDate
        : null;
    out.push({
      clausePath,
      obligor:
        typeof o.obligor === 'string' ? o.obligor.trim().slice(0, 80) : '',
      obligee:
        typeof o.obligee === 'string' ? o.obligee.trim().slice(0, 80) : '',
      what: what.slice(0, 160),
      kind: KINDS.has(o.kind as ObligationKind)
        ? (o.kind as ObligationKind)
        : 'OTHER',
      trigger:
        typeof o.trigger === 'string' ? o.trigger.trim().slice(0, 200) : '',
      dueDate,
      recurrence: RECURRENCES.has(o.recurrence as ObligationRecurrence)
        ? (o.recurrence as ObligationRecurrence)
        : 'NONE',
      reciprocal: o.reciprocal === true,
      confidence:
        typeof o.confidence === 'number'
          ? Math.min(1, Math.max(0, o.confidence))
          : 0.5,
    });
  }
  return out;
};

export const obligationsPrompt = (
  parties: ObligationParty[],
  clauses: ObligationClause[],
  max = 30_000,
): string => {
  let out = `PARTIES: ${parties.length ? parties.map((p) => `${p.name} (${p.role || 'role unknown'})`).join('; ') : 'not resolved'}\nCLAUSES:\n`;
  for (const c of clauses) {
    if (
      ['DEFINITIONS', 'RECITALS', 'SIGNATURES', 'PARTIES'].includes(
        c.clauseType,
      )
    )
      continue;
    const line = `[§${c.clausePath}] ${c.heading ? `${c.heading.replace(/\s+/g, ' ')} ` : ''}${c.subject ? `(${c.subject}) ` : ''}${c.summary ? `${c.summary} | ` : ''}${c.text.replace(/\s+/g, ' ').slice(0, 500)}\n`;
    if (out.length + line.length > max) {
      out += '[further clauses omitted for length]\n';
      break;
    }
    out += line;
  }
  return out;
};

export const proposeObligationsWithModel = async (
  parties: ObligationParty[],
  clauses: ObligationClause[],
  complete: Complete,
): Promise<ProposedObligation[]> => {
  if (clauses.length === 0) return [];
  return parseObligations(
    await complete(OBLIGATIONS_SYSTEM, obligationsPrompt(parties, clauses)),
    new Set(clauses.map((c) => c.clausePath)),
  );
};
