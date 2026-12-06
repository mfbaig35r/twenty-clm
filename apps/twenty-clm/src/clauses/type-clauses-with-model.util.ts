import { CLAUSE_TYPES, type ClauseType } from 'src/clauses/clause-types';

/**
 * A model pass over the clauses the rules left as Other. It only ever fills an Other, never overrides a rule,
 * and it records MODEL as the source so a reader knows which labels came from where. Off unless AI_PROVIDER is
 * anthropic; the stub provider has no model and leaves clauses alone.
 */
export type UntypedClause = { id: string; clausePath: string; heading: string | null; text: string };
export type ModelTyping = { id: string; clauseType: ClauseType; confidence: number };

export const MIN_CONFIDENCE = 0.6;
const BATCH = 40;
const EXCERPT = 700;

const SYSTEM = `You label clauses of commercial contracts for a legal team. For each clause you are given an id and the start of its text. Return ONLY a JSON array of {"id": string, "type": one of ${CLAUSE_TYPES.join(', ')}, "confidence": number 0-1}. Use OTHER when no listed type fits; the list is of clause subjects, not of words that appear. A sub-clause takes the subject it actually regulates. Never invent ids.`;

/** Model replies are text; this keeps only well-formed labels for known ids and known types. */
export const parseTypings = (reply: string, knownIds: Set<string>): ModelTyping[] => {
  const start = reply.indexOf('[');
  const end = reply.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed.flatMap((item) => {
    const p = item as { id?: unknown; type?: unknown; confidence?: unknown };
    if (typeof p.id !== 'string' || !knownIds.has(p.id) || seen.has(p.id)) return [];
    if (typeof p.type !== 'string' || !(CLAUSE_TYPES as readonly string[]).includes(p.type)) return [];
    seen.add(p.id);
    const confidence = typeof p.confidence === 'number' ? Math.min(1, Math.max(0, p.confidence)) : 0.5;
    return [{ id: p.id, clauseType: p.type as ClauseType, confidence }];
  });
};

/** The prompt body for one batch: id, path, heading and an excerpt per clause. */
export const batchPrompt = (clauses: UntypedClause[]): string =>
  clauses.map((c) => `id: ${c.id}\npath: ${c.clausePath}${c.heading ? `\nheading: ${c.heading}` : ''}\ntext: ${c.text.replace(/\s+/g, ' ').slice(0, EXCERPT)}`).join('\n\n');

export type Complete = (system: string, user: string) => Promise<string>;

/** Anthropic Messages API as a plain text-in, text-out function; the only place a key is used. */
export const anthropicComplete = (apiKey: string, model: string): Complete => async (system, user) => {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 4000, system, messages: [{ role: 'user', content: user }] }),
  });
  if (!response.ok) throw new Error(`Anthropic API ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const body = (await response.json()) as { content?: { type: string; text?: string }[] };
  return (body.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
};

/**
 * Labels for the given Other clauses, in batches, keeping only labels above the confidence floor that are not
 * OTHER themselves. Pure apart from the `complete` call, so tests can hand it a fake.
 */
export const typeClausesWithModel = async (clauses: UntypedClause[], complete: Complete): Promise<ModelTyping[]> => {
  const out: ModelTyping[] = [];
  for (let i = 0; i < clauses.length; i += BATCH) {
    const batch = clauses.slice(i, i + BATCH);
    const reply = await complete(SYSTEM, batchPrompt(batch));
    for (const t of parseTypings(reply, new Set(batch.map((c) => c.id)))) if (t.clauseType !== 'OTHER' && t.confidence >= MIN_CONFIDENCE) out.push(t);
  }
  return out;
};
