import {
  EXTRACTABLE_FIELDS,
  type ExtractableField,
  isExtractableField,
} from 'src/extraction/types';
import { type Complete } from 'src/model/complete.type';
import { DIGEST_PROMPT } from 'src/prompts/digest.prompt';

/**
 * One call per version, after the clauses are labelled: a short digest with a clause citation on every sentence,
 * the document's intent, and the contract fields the document supports, each with the clause it came from and the
 * passage. The model sees our own clause summaries and the facts the rules read, never the whole text. Pure apart
 * from `complete`.
 */
export type DigestClause = {
  clausePath: string;
  heading: string | null;
  subject: string | null;
  summary: string | null;
  text: string;
  clauseType: string;
  facts: string[];
};
export type DigestParty = { name: string; role: string; aliases: string[] };
export type DigestIntent =
  | 'PRIMARY_CONTRACT'
  | 'AMENDMENT'
  | 'SCOPED_ENGAGEMENT'
  | 'UNILATERAL'
  | 'OTHER';
export type FieldProposal = {
  field: ExtractableField;
  value: string;
  clausePath: string;
  quote: string;
  confidence: number;
};
export type Digest = {
  intent: DigestIntent;
  digest: string;
  droppedSentences: number;
  fields: FieldProposal[];
};

const FIELD_KEYS = new Set<string>(EXTRACTABLE_FIELDS);

/** Model replies are text; keep a well-formed digest, a known intent and well-formed field proposals. */
export const parseDigest = (
  reply: string,
  knownPaths: Set<string>,
): Digest | null => {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let parsed: { intent?: unknown; digest?: unknown; fields?: unknown };
  try {
    parsed = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return null;
  }
  const intents: DigestIntent[] = [
    'PRIMARY_CONTRACT',
    'AMENDMENT',
    'SCOPED_ENGAGEMENT',
    'UNILATERAL',
    'OTHER',
  ];
  const intent = intents.includes(parsed.intent as DigestIntent)
    ? (parsed.intent as DigestIntent)
    : 'OTHER';
  const { text: digest, dropped } = keepCitedSentences(
    typeof parsed.digest === 'string' ? parsed.digest : '',
    knownPaths,
  );
  const fields: FieldProposal[] = [];
  const raw =
    parsed.fields && typeof parsed.fields === 'object'
      ? (parsed.fields as Record<string, unknown>)
      : {};
  for (const [key, v] of Object.entries(raw)) {
    if (
      !FIELD_KEYS.has(key) ||
      !isExtractableField(key) ||
      !v ||
      typeof v !== 'object'
    )
      continue;
    const f = v as {
      value?: unknown;
      clausePath?: unknown;
      quote?: unknown;
      confidence?: unknown;
    };
    if (typeof f.value !== 'string' || !f.value.trim()) continue;
    // The model may write the path as "§0.18", "[§0.18]" or "[§0.18, §5]": keep the first path, bare.
    const clausePath =
      typeof f.clausePath === 'string'
        ? (f.clausePath.match(/[0-9][0-9A-Za-z.]*/)?.[0] ?? '')
        : '';
    fields.push({
      field: key,
      value: f.value.trim(),
      clausePath,
      quote: typeof f.quote === 'string' ? f.quote.trim().slice(0, 1000) : '',
      confidence:
        typeof f.confidence === 'number'
          ? Math.min(1, Math.max(0, f.confidence))
          : 0.5,
    });
  }
  return { intent, digest, droppedSentences: dropped, fields };
};

/** Every sentence must cite at least one clause path that exists; the others are dropped and counted. */
export const keepCitedSentences = (
  digest: string,
  knownPaths: Set<string>,
): { text: string; dropped: number } => {
  // Split on sentence ends followed by a space; the dots inside a citation like [§2.1] never precede a space.
  // Abbreviations ("U.S.", "Inc.", "No.") are protected first so "Stream U.S. Data Centers" stays one sentence.
  const protectedText = digest
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([A-Z])\.(?=[A-Z]\.|\s|$)/g, '$1\u2024')
    .replace(
      /\b(Inc|Ltd|Co|Corp|No|Nos|St|Mr|Mrs|Ms|Dr|Jr|Sr|LLC|L\u2024L\u2024C|L\u2024P|vs|etc|approx)\.(?=\s)/g,
      '$1\u2024',
    );
  const sentences = protectedText
    .split(/(?<=[.!?]|\])\s+(?=[A-Z"“(])/)
    .map((x) => x.replace(/\u2024/g, '.'));
  const kept: string[] = [];
  let dropped = 0;
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const cites = [...sentence.matchAll(/§\s*([0-9A-Za-z.]+)/g)].map(
      (m) => m[1],
    );
    if (cites.length > 0 && cites.every((c) => knownPaths.has(c)))
      kept.push(sentence);
    else dropped += 1;
  }
  return { text: kept.join(' '), dropped };
};

/** The prompt body: parties, our side, then the clauses with their summaries and facts, in order, within a budget. */
export const digestPrompt = (
  parties: DigestParty[],
  ourEntities: string[],
  clauses: DigestClause[],
  max = 24_000,
): string => {
  const head = [
    `PARTIES: ${parties.length ? parties.map((p) => `${p.name} (${p.role || 'role unknown'})${p.aliases.length ? `, also "${p.aliases.slice(0, 4).join('", "')}"` : ''}`).join('; ') : 'not resolved'}`,
    `OUR_ENTITIES: ${ourEntities.length ? ourEntities.join(' | ') : 'not set'}`,
    'CLAUSES:',
  ].join('\n');
  let out = `${head}\n`;
  for (const c of clauses) {
    const line = `[§${c.clausePath}] ${c.heading ? `${c.heading.replace(/\s+/g, ' ')} ` : ''}${c.subject ? `(${c.subject}) ` : ''}${c.clauseType !== 'OTHER' ? `{${c.clauseType}} ` : ''}${c.summary ?? c.text.replace(/\s+/g, ' ').slice(0, 200)}${c.facts.length ? ` | facts: ${c.facts.slice(0, 8).join('; ')}` : ''}\n`;
    if (out.length + line.length > max) {
      out += '[further clauses omitted for length]\n';
      break;
    }
    out += line;
  }
  return out;
};

export const digestWithModel = async (
  parties: DigestParty[],
  ourEntities: string[],
  clauses: DigestClause[],
  complete: Complete,
): Promise<Digest | null> => {
  if (clauses.length === 0) return null;
  const reply = await complete(
    DIGEST_PROMPT.system,
    digestPrompt(parties, ourEntities, clauses),
  );
  return parseDigest(reply, new Set(clauses.map((c) => c.clausePath)));
};
