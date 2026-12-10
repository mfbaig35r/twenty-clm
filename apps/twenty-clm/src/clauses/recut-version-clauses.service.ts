import { GetObjectCommand } from '@aws-sdk/client-s3';
import { CoreApiClient } from 'twenty-client-sdk/core';

import {
  canonicalSubject,
  subjectFromHeading,
} from 'src/clauses/clause-subject.util';
import {
  carryOver,
  matchClauses,
  type MatchHow,
  type OldClause,
} from 'src/clauses/recut-match.util';
import { segmentDocx } from 'src/clauses/segment-docx.util';
import { createS3Client } from 'src/s3-client/create-s3-client';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const BATCH = 60;
/**
 * The app's budget is 500 requests a minute, reads included. Writes are spaced to leave room for the reads, and a
 * refusal waits out the minute and tries again, up to three times, before the version is reported as failed.
 */
const WRITE_GAP_MS = 250;
const RATE_LIMIT_WAIT_MS = 61_000;
const RATE_LIMIT_RETRIES = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isRateLimit = (error: unknown) =>
  /rate limit/i.test(
    error instanceof Error ? error.message : JSON.stringify(error),
  );
/** One paced write; a rate-limit refusal (which Twenty applies before executing) waits and tries once more. */
const paced = async <T>(write: () => Promise<T>): Promise<T> => {
  await sleep(WRITE_GAP_MS);
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await write();
    } catch (error) {
      if (!isRateLimit(error) || attempt >= RATE_LIMIT_RETRIES) throw error;
      await sleep(RATE_LIMIT_WAIT_MS);
    }
  }
};

type Phase = 'started' | 'finished';
/** Event detail is stored as JSON text and read back as such; a malformed one reads as empty. */
export const parseDetail = (
  raw: unknown,
): { phase?: Phase; oldIds?: string[] } => {
  if (raw && typeof raw === 'object') return raw as { phase?: Phase };
  try {
    return JSON.parse(String(raw ?? '{}')) as { phase?: Phase };
  } catch {
    return {};
  }
};
/** The last re-cut event of a version, with the old clause ids a started one recorded. */
const lastRecutEvent = async (
  client: CoreApiClient,
  documentVersionId: string,
): Promise<{ phase: Phase; oldIds: string[] } | null> => {
  const { documentEvents } = await client.query({
    documentEvents: {
      __args: {
        filter: {
          eventType: { eq: 'CLAUSES_RECUT' as never },
          documentVersionId: { eq: documentVersionId },
        },
        orderBy: [{ sequence: 'DescNullsLast' }],
        first: 1,
      },
      edges: { node: { detail: true } },
    },
  });
  // Event detail comes back as the JSON text it was stored as.
  const detail = parseDetail(documentEvents?.edges?.[0]?.node.detail);
  if (!detail?.phase) return null;
  return { phase: detail.phase, oldIds: detail.oldIds ?? [] };
};

type LinkedObject = 'documentEntities' | 'extractionProposals' | 'obligations';
const LINKED: readonly LinkedObject[] = [
  'documentEntities',
  'extractionProposals',
  'obligations',
];

export type RecutPlan = {
  documentVersionId: string;
  contractId: string;
  skipped?: string;
  clauses: { before: number; after: number; emptyDropped: number };
  matched: Record<MatchHow, number>;
  carried: { types: number; subjects: number };
  /** Rows pointing at an old clause, by object, and how many would lose their clause (old clause matched nothing). */
  links: Record<LinkedObject, { total: number; orphaned: number }>;
  coverage: number;
  applied: boolean;
  /** Rows a run that died part-way left behind; removed before the new rows are written. */
  leftovers?: number;
};

/** Which rows of one object point at any of the old clauses. Obligations carry no version id, so every object is asked by clause id. */
const linkedRows = async (
  client: CoreApiClient,
  object: LinkedObject,
  oldClauseIds: readonly string[],
): Promise<{ id: string; documentClauseId: string }[]> => {
  const out: { id: string; documentClauseId: string }[] = [];
  for (let i = 0; i < oldClauseIds.length; i += PAGE) {
    const chunk = oldClauseIds.slice(i, i + PAGE);
    const edges = await pageAll((after) =>
      client
        .query({
          [object]: {
            __args: {
              filter: { documentClauseId: { in: chunk } },
              first: PAGE,
              after,
            },
            edges: { node: { id: true, documentClauseId: true } },
            pageInfo: PAGE_INFO,
          },
        } as never)
        .then(
          (r) =>
            (r as Record<string, unknown>)[object] as {
              edges?:
                | { node: { id: string; documentClauseId?: string | null } }[]
                | null;
              pageInfo?: {
                hasNextPage?: boolean | null;
                endCursor?: string | null;
              } | null;
            },
        ),
    );
    for (const { node } of edges)
      if (node.documentClauseId)
        out.push({ id: node.id, documentClauseId: node.documentClauseId });
  }
  return out;
};

/**
 * Cuts a stored version again with the current segmenter and moves everything that pointed at the old clauses onto
 * the new ones: the model's types and subjects (carried where the text or span is the same), and every entity,
 * proposal and obligation link (re-anchored by text, path, span or position). Old rows are soft-deleted last, so a
 * failure part-way leaves both sets and a count that says "partial". With dryRun it only reports the plan.
 */
export const recutVersionClauses = async (
  documentVersionId: string,
  dryRun = true,
): Promise<RecutPlan> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const { documentVersion: version } = await client
    .query({
      documentVersion: {
        __args: { filter: { id: { eq: documentVersionId } } },
        id: true,
        fileName: true,
        fileType: true,
        storageKey: true,
        contractId: true,
        isLocked: true,
        clauseCount: true,
        matterId: true,
      },
    })
    .catch((error) => notFoundAs(error, { documentVersion: null }));
  if (!version?.storageKey || !version.contractId)
    throw new Error('Document version not found');
  const { contractId } = version;
  const empty = (skipped: string): RecutPlan => ({
    documentVersionId,
    contractId,
    skipped,
    clauses: { before: 0, after: 0, emptyDropped: 0 },
    matched: { hash: 0, path: 0, overlap: 0, position: 0, none: 0 },
    carried: { types: 0, subjects: 0 },
    links: {
      documentEntities: { total: 0, orphaned: 0 },
      extractionProposals: { total: 0, orphaned: 0 },
      obligations: { total: 0, orphaned: 0 },
    },
    coverage: 0,
    applied: false,
  });
  const isDocx =
    version.fileType === DOCX ||
    (version.fileName ?? '').toLowerCase().endsWith('.docx');
  if (!isDocx) return empty('not a .docx');

  const old: OldClause[] = (
    await pageAll((after) =>
      client
        .query({
          documentClauses: {
            __args: {
              filter: { documentVersionId: { eq: documentVersionId } },
              first: PAGE,
              after,
            },
            edges: {
              node: {
                id: true,
                ordinal: true,
                clausePath: true,
                charStart: true,
                charEnd: true,
                sha256: true,
                clauseType: true,
                typeSource: true,
                subject: true,
                subjectSource: true,
                heading: true,
                text: true,
              },
            },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    )
  ).map(({ node }) => ({
    id: node.id,
    ordinal: node.ordinal ?? 0,
    clausePath: node.clausePath ?? '',
    charStart: node.charStart ?? 0,
    charEnd: node.charEnd ?? 0,
    sha256: node.sha256 ?? '',
    clauseType: node.clauseType ?? 'OTHER',
    typeSource: node.typeSource ?? 'RULES',
    subject: node.subject ?? '',
    subjectSource: node.subjectSource ?? 'HEADING',
    emptyRow: !(node.heading ?? '') && !(node.text ?? '').trim(),
  }));
  if (old.length === 0) return empty('never indexed');
  // A run that died part-way left its started event and, possibly, some new rows. Those rows are leftovers: no
  // link was moved before every new row existed, so they can go, and the old set is exactly what the event says.
  const last = await lastRecutEvent(client, documentVersionId);
  if (last?.phase === 'finished' && !dryRun) return empty('already re-cut');
  let leftovers: string[] = [];
  if (last?.phase === 'started') {
    const oldSet = new Set(last.oldIds);
    leftovers = old.filter((o) => !oldSet.has(o.id)).map((o) => o.id);
    for (let i = old.length - 1; i >= 0; i -= 1)
      if (!oldSet.has(old[i].id)) old.splice(i, 1);
    if (old.length === 0)
      return empty('started event names no surviving clauses');
  }

  const storage = readStorageConfig();
  const object = await createS3Client(storage, 'internal').send(
    new GetObjectCommand({
      Bucket: version.isLocked ? storage.bucketSigned : storage.bucketVersions,
      Key: version.storageKey,
    }),
  );
  const segmentation = segmentDocx(
    await readObjectBytes(object, version.storageKey),
  );
  const fresh = segmentation.clauses;
  const matches = matchClauses(old, fresh);
  const matchById = new Map(matches.map((m) => [m.oldId, m]));

  // What each new clause inherits, and the first subject from its heading where nothing is inherited.
  const inherited = new Map<
    number,
    { clauseType?: string; subject?: string }
  >();
  for (const o of old) {
    const m = matchById.get(o.id)!;
    if (m.newOrdinal === null) continue;
    const carry = carryOver(o, m.how);
    if (carry.clauseType || carry.subject)
      inherited.set(m.newOrdinal, { ...inherited.get(m.newOrdinal), ...carry });
  }
  const plan: RecutPlan = {
    ...empty(''),
    skipped: undefined,
    clauses: {
      before: old.length,
      after: fresh.length,
      emptyDropped: old.filter((o) => (o as { emptyRow?: boolean }).emptyRow)
        .length,
    },
    coverage: segmentation.coverage,
  };
  for (const m of matches) plan.matched[m.how] += 1;
  for (const v of inherited.values()) {
    if (v.clauseType) plan.carried.types += 1;
    if (v.subject) plan.carried.subjects += 1;
  }
  const links: Record<
    LinkedObject,
    { id: string; documentClauseId: string }[]
  > = {
    documentEntities: [],
    extractionProposals: [],
    obligations: [],
  };
  for (const name of LINKED) {
    links[name] = await linkedRows(
      client,
      name,
      old.map((o) => o.id),
    );
    plan.links[name] = {
      total: links[name].length,
      orphaned: links[name].filter(
        (r) => matchById.get(r.documentClauseId)?.newOrdinal == null,
      ).length,
    };
  }
  if (dryRun) return { ...plan, leftovers: leftovers.length };

  // 0. Leftovers of a run that died go first, then the started event names the old set for any later recovery.
  for (let i = 0; i < leftovers.length; i += PAGE)
    await paced(() =>
      client.mutation({
        deleteDocumentClauses: {
          __args: { filter: { id: { in: leftovers.slice(i, i + PAGE) } } },
          id: true,
        },
      }),
    );
  if (last?.phase !== 'started')
    await recordDocumentEvent({
      eventType: 'CLAUSES_RECUT',
      name: `Clauses re-cut started · ${old.length} clauses`,
      actor: 'Twenty CLM',
      contractId,
      documentVersionId,
      detail: { phase: 'started', oldIds: old.map((o) => o.id) },
    });

  // 1. New clause rows, with what they inherit.
  const newIdByOrdinal = new Map<number, string>();
  for (let i = 0; i < fresh.length; i += BATCH) {
    const batch = fresh.slice(i, i + BATCH);
    const created = await paced(() =>
      client.mutation({
        createDocumentClauses: {
          __args: {
            data: batch.map((c) => {
              const carry = inherited.get(c.ordinal) ?? {};
              const heading = subjectFromHeading(c.heading);
              const subject = carry.subject
                ? canonicalSubject(carry.subject)
                : (heading ?? '');
              return {
                name: c.heading
                  ? `${c.clausePath} ${c.heading}`.trim()
                  : `${c.clausePath} ${c.text.slice(0, 60).replace(/\s+/g, ' ')}`.trim(),
                clausePath: c.clausePath,
                heading: c.heading ?? '',
                number: c.number ?? '',
                ordinal: c.ordinal,
                level: c.level,
                text: c.text,
                charStart: c.charStart,
                charEnd: c.charEnd,
                sha256: c.sha256,
                clauseType: (carry.clauseType ??
                  c.clauseType) as typeof c.clauseType,
                typeSource: (carry.clauseType ? 'MODEL' : 'RULES') as
                  'MODEL' | 'RULES',
                subject,
                subjectSource: (carry.subject ? 'MODEL' : 'HEADING') as
                  'MODEL' | 'HEADING',
                documentVersionId,
                contractId,
                matterId: version.matterId ?? undefined,
              };
            }),
          },
          id: true,
          ordinal: true,
        },
      }),
    );
    const rows = created.createDocumentClauses ?? [];
    if (rows.length !== batch.length)
      throw new Error(
        `createDocumentClauses returned ${rows.length} of ${batch.length} rows for ${documentVersionId}`,
      );
    for (const r of rows) newIdByOrdinal.set(r.ordinal ?? -1, r.id);
  }
  // 2. Every link moves to the new clause its old clause maps to; one bulk update per target.
  for (const name of LINKED) {
    const byTarget = new Map<string, string[]>();
    for (const r of links[name]) {
      const m = matchById.get(r.documentClauseId);
      const target =
        m?.newOrdinal == null ? null : newIdByOrdinal.get(m.newOrdinal);
      if (!target) continue; // orphaned: the row keeps pointing at a soft-deleted clause and is counted in the plan
      byTarget.set(target, [...(byTarget.get(target) ?? []), r.id]);
    }
    for (const [target, ids] of byTarget)
      for (let i = 0; i < ids.length; i += PAGE) {
        const mutation = `update${name.charAt(0).toUpperCase()}${name.slice(1)}`;
        await client.mutation({
          [mutation]: {
            __args: {
              filter: { id: { in: ids.slice(i, i + PAGE) } },
              data: { documentClauseId: target },
            },
            id: true,
          },
        } as never);
      }
  }
  // 3. Old clause rows go last; the count is written after them and marks the re-cut as finished.
  const oldIds = old.map((o) => o.id);
  for (let i = 0; i < oldIds.length; i += PAGE)
    await client.mutation({
      deleteDocumentClauses: {
        __args: { filter: { id: { in: oldIds.slice(i, i + PAGE) } } },
        id: true,
      },
    });
  await client.mutation({
    updateDocumentVersion: {
      __args: {
        id: documentVersionId,
        data: {
          clauseCoverage: segmentation.coverage,
          clauseCount: fresh.length,
        },
      },
      id: true,
    },
  });
  await recordDocumentEvent({
    eventType: 'CLAUSES_RECUT',
    name: `Clauses re-cut · ${old.length} → ${fresh.length}`,
    actor: 'Twenty CLM',
    contractId,
    documentVersionId,
    detail: {
      phase: 'finished',
      before: old.length,
      after: fresh.length,
      emptyDropped: plan.clauses.emptyDropped,
      matched: plan.matched,
      carried: plan.carried,
      links: plan.links,
    },
  });
  return { ...plan, applied: true };
};
