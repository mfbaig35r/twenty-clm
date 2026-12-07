import { CLAUSE_TYPES, type ClauseType } from 'src/clauses/clause-types';
import { normaliseSubject } from 'src/clauses/clause-subject.util';

/**
 * A model pass over the clauses of a version. It names a subject for each clause (open vocabulary, a few
 * words) and picks the closest closed type, or OTHER when none fits. The subject is written for every clause
 * it sees; the type only ever replaces an Other the rules left, never a rule's answer. Off unless AI_PROVIDER
 * is anthropic. Pure apart from the `complete` call, so tests hand it a fake.
 */
export type ClauseForModel = {
  id: string;
  clausePath: string;
  heading: string | null;
  text: string;
};
export type ModelLabel = {
  id: string;
  subject: string | null;
  summary: string | null;
  clauseType: ClauseType;
  confidence: number;
};

export const MIN_CONFIDENCE = 0.6;
// 20 per call keeps a slow reasoning model inside the function's outbound timeout.
const BATCH = 20;
const EXCERPT = 1200;

export const SYSTEM = `You label the clauses of a contract for a legal team. For each clause you are given an id, its position, its heading if it has one, and the start of its text.

Return ONLY a JSON array, one item per id:
{"id": string,
 "subject": a short noun phrase naming what the clause regulates, 1 to 4 words, sentence case, singular, no trailing punctuation (examples: "Audit rights", "Negative covenants", "Subordination", "Multi-year budget", "Relocation assistance"),
 "summary": one plain sentence, at most 30 words, saying what the clause does: who must do what, or what it settles, with the figures that matter ("Lessee keeps the equipment insured for at least USD 5,000,000 and names Lessor as additional insured"). Only what the text says; nothing inferred,
 "type": the closest entry from this list, or OTHER when none genuinely fits: ${CLAUSE_TYPES.filter((t) => t !== 'OTHER').join(', ')},
 "confidence": number 0-1 for the type}

Rules. The subject describes this clause, not the document. When the heading names a real subject, the subject IS the heading, in sentence case, trimmed of numbering (heading "Representations and Warranties of Seller" gives subject "Representations and warranties of seller"); only when the heading is missing, a party name, an exhibit label or page furniture do you compose a subject from the text. Use the singular ("Purchase option", not "Purchase options"). The type list names subjects, not words that appear: a clause mentioning "liability" in passing is not a liability clause. Choose OTHER freely; a good subject matters more than forcing a type. A sub-clause takes the subject it actually regulates, which may differ from its parent. Never invent ids and never skip one.`;

/** Model replies are text; this keeps only well-formed labels for known ids and known types, one per id. */
export const parseLabels = (
  reply: string,
  knownIds: Set<string>,
): ModelLabel[] => {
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
    const p = item as {
      id?: unknown;
      subject?: unknown;
      summary?: unknown;
      type?: unknown;
      confidence?: unknown;
    };
    if (typeof p.id !== 'string' || !knownIds.has(p.id) || seen.has(p.id))
      return [];
    seen.add(p.id);
    const clauseType =
      typeof p.type === 'string' &&
      (CLAUSE_TYPES as readonly string[]).includes(p.type)
        ? (p.type as ClauseType)
        : 'OTHER';
    const confidence =
      typeof p.confidence === 'number'
        ? Math.min(1, Math.max(0, p.confidence))
        : 0.5;
    const subject =
      typeof p.subject === 'string'
        ? normaliseSubject(p.subject) || null
        : null;
    const summary =
      typeof p.summary === 'string' && p.summary.trim().length >= 8
        ? p.summary.replace(/\s+/g, ' ').trim().slice(0, 400)
        : null;
    return [{ id: p.id, subject, summary, clauseType, confidence }];
  });
};

/** The prompt body for one batch: id, path, heading and an excerpt per clause. */
export const batchPrompt = (clauses: ClauseForModel[]): string =>
  clauses
    .map(
      (c) =>
        `id: ${c.id}\npath: ${c.clausePath}${c.heading ? `\nheading: ${c.heading.replace(/\s+/g, ' ')}` : ''}\ntext: ${c.text.replace(/\s+/g, ' ').slice(0, EXCERPT)}`,
    )
    .join('\n\n');

export type Complete = (system: string, user: string) => Promise<string>;

/** Anthropic Messages API as a plain text-in, text-out function; the only place a key is used. */
export const anthropicComplete =
  (
    apiKey: string,
    model: string,
    onUsage?: (usage: {
      inputTokens: number | null;
      outputTokens: number | null;
    }) => void,
  ): Complete =>
  async (system, user) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 6000,
        system,
        messages: [{ role: 'user', content: user }],
      }),
    });
    if (!response.ok)
      throw new Error(
        `Anthropic API ${response.status}: ${(await response.text()).slice(0, 200)}`,
      );
    const body = (await response.json()) as {
      content?: { type: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    onUsage?.({
      inputTokens: body.usage?.input_tokens ?? null,
      outputTokens: body.usage?.output_tokens ?? null,
    });
    return (body.content ?? [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('\n');
  };

/** Labels for the given clauses, in batches. Every id the model answered for comes back; callers decide what to write. */
export const isTransientModelError = (error: unknown): boolean =>
  /fetch failed|timeout|timed out|ECONNRESET|socket hang up|API 5\d\d|API 429/i.test(
    (error as Error)?.message ?? '',
  );

/** One batch; on a transient failure (a slow model outrunning the outbound timeout) it is split in two and retried once. */
const labelBatch = async (
  batch: ClauseForModel[],
  complete: Complete,
  depth = 0,
): Promise<ModelLabel[]> => {
  try {
    return parseLabels(
      await complete(SYSTEM, batchPrompt(batch)),
      new Set(batch.map((c) => c.id)),
    );
  } catch (error) {
    if (!isTransientModelError(error) || batch.length < 4 || depth >= 2)
      throw error;
    const half = Math.ceil(batch.length / 2);
    return [
      ...(await labelBatch(batch.slice(0, half), complete, depth + 1)),
      ...(await labelBatch(batch.slice(half), complete, depth + 1)),
    ];
  }
};

export const labelClausesWithModel = async (
  clauses: ClauseForModel[],
  complete: Complete,
): Promise<ModelLabel[]> => {
  const out: ModelLabel[] = [];
  for (let i = 0; i < clauses.length; i += BATCH)
    out.push(...(await labelBatch(clauses.slice(i, i + BATCH), complete)));
  return out;
};
