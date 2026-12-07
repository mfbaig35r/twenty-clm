import { CLAUSE_TYPES, type ClauseType } from 'src/clauses/clause-types';
import { normaliseSubject } from 'src/clauses/clause-subject.util';
import { type Complete } from 'src/model/complete.type';
import { LABELS_PROMPT } from 'src/prompts/labels.prompt';
import { errorMessage } from 'src/utils/error-message.util';

/**
 * A model pass over the clauses of a version. It names a subject for each clause (open vocabulary, a few
 * words) and picks the closest closed type, or OTHER when none fits. The subject is written for every clause
 * it sees; the type only ever replaces an Other the rules left, never a rule's answer. Pure apart from the
 * `complete` call, so tests hand it a fake.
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
/** What a labelling run produced, and why it stopped early when it did. */
export type LabelRun = {
  labels: ModelLabel[];
  /** The error that ended the run after at least one batch had succeeded; null when every batch came back. */
  failure: string | null;
};

export const MIN_CONFIDENCE = 0.6;
// 20 per call keeps a slow reasoning model inside the function's outbound timeout.
const BATCH = 20;
const EXCERPT = 1200;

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

/** A failure worth retrying: the network dropped, the call timed out, or the provider was busy. */
export const isTransientModelError = (error: unknown): boolean =>
  /fetch failed|timeout|timed out|ECONNRESET|socket hang up|API 5\d\d|API 429/i.test(
    errorMessage(error),
  );

/** One batch; on a transient failure (a slow model outrunning the outbound timeout) it is split in two and retried once. */
const labelBatch = async (
  batch: ClauseForModel[],
  complete: Complete,
  depth = 0,
): Promise<ModelLabel[]> => {
  try {
    return parseLabels(
      await complete(LABELS_PROMPT.system, batchPrompt(batch)),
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

/**
 * Labels for the given clauses, in batches. Every id the model answered for comes back; callers decide what to
 * write. A batch that fails before anything succeeded throws, so a bad key or a dead endpoint surfaces as itself.
 * A batch that fails after earlier batches succeeded ends the run and returns what was labelled so far with the
 * failure named, so the calls already paid for are not thrown away.
 */
export const labelClausesWithModel = async (
  clauses: ClauseForModel[],
  complete: Complete,
): Promise<LabelRun> => {
  const labels: ModelLabel[] = [];
  for (let i = 0; i < clauses.length; i += BATCH) {
    try {
      labels.push(...(await labelBatch(clauses.slice(i, i + BATCH), complete)));
    } catch (error) {
      if (i === 0) throw error;
      return { labels, failure: errorMessage(error).slice(0, 200) };
    }
  }
  return { labels, failure: null };
};
