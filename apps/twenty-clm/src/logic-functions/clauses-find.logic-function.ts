import { defineLogicFunction } from 'twenty-sdk/define';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { CLAUSE_TYPES, type ClauseType } from 'src/clauses/clause-types';
import {
  coverageBlock,
  type VersionIndexRow,
} from 'src/clauses/clause-coverage.util';
import { excerptAround } from 'src/clauses/excerpt-around.util';
import {
  badRequest,
  clampLimit,
  listEnvelope,
  type Warning,
} from 'src/portfolio/list-envelope.util';
import { escapeLike } from 'src/utils/escape-like.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { phraseVariants } from 'src/clauses/clause-subject.util';
import { routeBody } from 'src/utils/route-body.util';

type Input = {
  query?: string;
  /** `phrase` matches the words in order (default); `all_words` matches each word anywhere in the clause. */
  match?: 'phrase' | 'all_words';
  /** One type, kept for the workspace assistant's tool; `clauseTypes` is the list form. */
  clauseType?: string;
  clauseTypes?: string[];
  /** Matched case-insensitively against the clause's subject, the few words naming what it regulates. */
  subject?: string;
  contractId?: string;
  versionId?: string;
  /** Default true: only the latest version of each contract. False searches every stored version. */
  latestOnly?: boolean;
  matterId?: string;
  limit?: number;
  after?: string;
  excerptChars?: number;
  /** `compact` (default): what a citation and a next call need; `full`: every field, for reading in place. */
  detail?: 'compact' | 'full';
};

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;
const MIN_EXCERPT = 120;
const MAX_EXCERPT = 1000;
const DEFAULT_EXCERPT = 200;
const COMPACT_EXCERPT = 100;
const MAX_WORDS = 8;

const words = (q?: string) =>
  (q ?? '')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1)
    .slice(0, MAX_WORDS);

type VersionRow = VersionIndexRow & {
  id: string;
  contractId: string | null;
  versionNumber: number | null;
};

/** The versions a search covers, and which of them are the latest of their contract. */
const versionsInScope = async (
  client: CoreApiClient,
  input: Pick<Input, 'contractId' | 'versionId' | 'matterId'>,
): Promise<VersionRow[]> => {
  const and: Record<string, unknown>[] = [];
  if (input.versionId) and.push({ id: { eq: input.versionId } });
  if (input.contractId) and.push({ contractId: { eq: input.contractId } });
  if (input.matterId) and.push({ matterId: { eq: input.matterId } });
  const edges = await pageAll((after) =>
    client
      .query({
        documentVersions: {
          __args: { filter: and.length ? { and } : {}, first: PAGE, after },
          pageInfo: PAGE_INFO,
          edges: {
            node: {
              id: true,
              contractId: true,
              versionNumber: true,
              clauseCount: true,
              clauseCoverage: true,
            },
          },
        },
      })
      .then((r) => r.documentVersions),
  );
  return edges.map(({ node }) => ({
    id: node.id,
    contractId: node.contractId ?? null,
    versionNumber: node.versionNumber ?? null,
    clauseCount: node.clauseCount ?? null,
    clauseCoverage: node.clauseCoverage ?? null,
  }));
};

const latestOf = (versions: readonly VersionRow[]): VersionRow[] => {
  const byContract = new Map<string, VersionRow>();
  for (const v of versions) {
    const key = v.contractId ?? v.id;
    const current = byContract.get(key);
    if (!current || (v.versionNumber ?? 0) > (current.versionNumber ?? 0))
      byContract.set(key, v);
  }
  return [...byContract.values()];
};

/**
 * find_clauses: clause-level search over the repository with the coverage it ran against. Runs as the calling
 * member within the app's role, so it sees what they may see. Every hit carries the contract, the version, the
 * clause path and the offsets, so the answer can cite it; the full text is one get_clause call away.
 */
const handler = async (event: unknown) => {
  const input = routeBody<Input>(event);
  const warnings: Warning[] = [];
  const limit = clampLimit(input.limit, DEFAULT_LIMIT, MAX_LIMIT);
  const detail = input.detail === 'full' ? 'full' : 'compact';
  const excerptChars = clampLimit(
    input.excerptChars,
    detail === 'full' ? DEFAULT_EXCERPT : COMPACT_EXCERPT,
    MAX_EXCERPT,
  );
  const chars =
    detail === 'full' ? Math.max(MIN_EXCERPT, excerptChars) : excerptChars;
  const requestedTypes = [
    ...(input.clauseTypes ?? []),
    ...(input.clauseType ? [input.clauseType] : []),
  ];
  const unknownTypes = requestedTypes.filter(
    (t) => !(CLAUSE_TYPES as readonly string[]).includes(t),
  );
  if (unknownTypes.length)
    return badRequest('Unknown clause types', {
      unknown: unknownTypes,
      allowed: CLAUSE_TYPES,
    });
  const types = [...new Set(requestedTypes)] as ClauseType[];
  const latestOnly = input.latestOnly !== false;
  const match = input.match === 'all_words' ? 'all_words' : 'phrase';
  const phrase = (input.query ?? '').replace(/\s+/g, ' ').trim();
  const terms = words(input.query);

  const client = new CoreApiClient();
  const allVersions = await versionsInScope(client, input);
  const scopeVersions =
    latestOnly && !input.versionId ? latestOf(allVersions) : allVersions;
  const scopeLabel = input.versionId
    ? 'one version'
    : input.contractId
      ? `${latestOnly ? 'latest version' : `${scopeVersions.length} versions`} of one contract`
      : `${latestOnly ? 'latest version' : 'every version'} of ${latestOf(allVersions).length} contracts${input.matterId ? ' in the matter' : ''}`;

  const and: Record<string, unknown>[] = [];
  if (phrase && match === 'phrase') {
    // One concept, several spellings: "change in control" must find "change of control" clauses and back.
    const likes = phraseVariants(phrase).map((v) => `%${escapeLike(v)}%`);
    and.push({
      or: likes.flatMap((like) => [
        { text: { ilike: like } },
        { heading: { ilike: like } },
        { subject: { ilike: like } },
      ]),
    });
  } else {
    for (const w of terms) and.push({ text: { ilike: `%${escapeLike(w)}%` } });
  }
  if (input.subject?.trim())
    and.push({
      or: phraseVariants(input.subject.trim()).map((v) => ({
        subject: { ilike: `%${escapeLike(v)}%` },
      })),
    });
  if (types.length) and.push({ clauseType: { in: types } });
  if (input.versionId) and.push({ documentVersionId: { eq: input.versionId } });
  else if (latestOnly)
    and.push({ documentVersionId: { in: scopeVersions.map((v) => v.id) } });
  else if (input.contractId) and.push({ contractId: { eq: input.contractId } });
  else if (input.matterId) and.push({ matterId: { eq: input.matterId } });

  if (and.length === 0 || (!phrase && !input.subject && !types.length))
    warnings.push({
      code: 'broad_query',
      message:
        'No query, subject or type given; results are the first clauses in document order',
    });

  const { documentClauses } = await client.query({
    documentClauses: {
      __args: {
        filter: and.length ? { and } : {},
        orderBy: [{ contractId: 'AscNullsLast' }, { ordinal: 'AscNullsLast' }],
        first: limit,
        ...(input.after ? { after: input.after } : {}),
      },
      totalCount: true,
      pageInfo: PAGE_INFO,
      edges: {
        node: {
          id: true,
          clausePath: true,
          heading: true,
          clauseType: true,
          typeSource: true,
          subject: true,
          subjectSource: true,
          text: true,
          charStart: true,
          charEnd: true,
          documentVersionId: true,
          contract: { id: true, name: true },
          documentVersion: {
            name: true,
            versionNumber: true,
            documentIntent: true,
          },
        },
      },
    },
  });

  // A typed search hides the phrase's hits under other types; say how many, so a type filter never becomes a
  // silent claim of absence. One count query, same filter without the type clause.
  if (types.length && (phrase || terms.length)) {
    const without = and.filter((c) => !('clauseType' in c));
    const { documentClauses: untyped } = await client.query({
      documentClauses: {
        __args: { filter: { and: without }, first: 1 },
        totalCount: true,
        edges: { node: { id: true } },
      },
    });
    const extra =
      (untyped?.totalCount ?? 0) - (documentClauses?.totalCount ?? 0);
    if (extra > 0)
      warnings.push({
        code: 'matches_outside_types',
        message: `${extra} more clauses match the query but are typed outside clause_types and were excluded; drop clause_types to see them`,
      });
  }

  const needle = phrase || terms[0];
  const hits = (documentClauses?.edges ?? []).map(({ node }) => {
    const text = node.text ?? '';
    const { excerpt, matchedAt } = excerptAround(text, needle, chars);
    const inText = matchedAt !== null;
    const inHeading =
      !!needle &&
      (node.heading ?? '').toLowerCase().includes(needle.toLowerCase());
    const inSubject =
      !!needle &&
      (node.subject ?? '').toLowerCase().includes(needle.toLowerCase());
    const compact = {
      clauseId: node.id,
      contractId: node.contract?.id ?? null,
      contract: node.contract?.name ?? null,
      versionNumber: node.documentVersion?.versionNumber ?? null,
      clausePath: node.clausePath,
      heading: node.heading || null,
      clauseType: node.clauseType,
      subject: node.subject || null,
      matchedIn: needle
        ? ([
            inSubject && 'subject',
            inHeading && 'heading',
            inText && 'text',
          ].filter(Boolean) as string[])
        : [],
      excerpt,
    };
    if (detail === 'compact') return compact;
    return {
      ...compact,
      version: node.documentVersion?.name ?? null,
      versionId: node.documentVersionId ?? null,
      documentIntent: node.documentVersion?.documentIntent ?? null,
      typeSource: node.typeSource ?? null,
      subjectSource: node.subjectSource ?? null,
      charStart: node.charStart,
      charEnd: node.charEnd,
    };
  });

  warnings.push({
    code: 'pattern_match',
    message:
      match === 'phrase'
        ? 'Matches the phrase as written in clause text, heading or subject by pattern, not by meaning; synonyms and reworded clauses are not found'
        : 'Every word must occur somewhere in the clause text; this is a conjunction, not a ranking',
  });

  const { items, ...envelope } = listEnvelope(
    hits,
    documentClauses?.totalCount ?? null,
    documentClauses?.pageInfo?.hasNextPage
      ? documentClauses.pageInfo.endCursor
      : null,
    warnings,
  );
  return {
    query: input.query ?? '',
    match,
    detail,
    count: items.length,
    hits: items,
    ...envelope,
    coverage: coverageBlock(scopeLabel, scopeVersions, false),
  };
};

export default defineLogicFunction({
  universalIdentifier: '21772c85-1ddc-4dc3-aa8e-8c4511d01ad0',
  name: 'clauses-find',
  description:
    'find_clauses: search the contract repository at clause level and learn what the search covered. Returns clauses with contract, version, path, type (and whether rules or the model typed it), subject and an excerpt around the match, plus a coverage block saying how many versions were indexed; use clauses-get for the full text. Change of control, exclusivity, most-favoured-nation and the like are subjects, not types: pass them as subject or as the phrase.',
  timeoutSeconds: 30,
  handler,
  httpRouteTriggerSettings: {
    path: '/clauses/find',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Phrase to find in clause text, heading or subject',
        },
        match: {
          type: 'string',
          description: 'phrase (default) or all_words',
        },
        subject: {
          type: 'string',
          description:
            'What the clause regulates, in a few words, e.g. change of control',
        },
        contractId: { type: 'string', description: 'Limit to one contract' },
        clauseType: {
          type: 'string',
          description: `Limit to one clause type: ${CLAUSE_TYPES.join(', ')}`,
        },
        latestOnly: {
          type: 'boolean',
          description: 'Default true: only the latest version of each contract',
        },
        limit: {
          type: 'number',
          description: 'Max results, up to 50 (default 20)',
        },
        after: { type: 'string', description: 'Cursor from a previous result' },
      },
    },
  },
});
