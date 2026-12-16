import { GetObjectCommand } from '@aws-sdk/client-s3';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { subjectFromHeading } from 'src/clauses/clause-subject.util';
import { digestVersion } from 'src/clauses/digest-version.service';
import { extractEntities } from 'src/clauses/extract-entities.util';
import { resolveVersionParties } from 'src/clauses/resolve-version-parties.service';
import { segmentDocument } from 'src/clauses/segment-document.util';
import { segmentableFile } from 'src/clauses/segmentable-file.util';
import { typeVersionClausesWithModel } from 'src/clauses/type-version-clauses.service';
import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { createS3Client } from 'src/s3-client/create-s3-client';
import { errorMessage } from 'src/utils/error-message.util';
import { notFoundAs } from 'src/utils/not-found-as.util';
import { PAGE, PAGE_INFO, pageAll } from 'src/utils/page-all.util';
import { readObjectBytes } from 'src/utils/read-object-bytes.util';
import { readStorageConfig } from 'src/utils/read-storage-config.util';
import { recordDocumentEvent } from 'src/utils/record-document-event.util';

const BATCH = 60;

/**
 * The count is written last, after every clause and fact batch, so it is the marker of a finished index.
 * Rows without a count mean an earlier run died part-way; that version must be cut again, not skipped.
 */
export const indexState = (
  clauseCount: number | null | undefined,
  hasClauseRows: boolean,
): 'fresh' | 'partial' | 'indexed' => {
  if (clauseCount !== null && clauseCount !== undefined) return 'indexed';
  return hasClauseRows ? 'partial' : 'fresh';
};

export type ModelStep = 'labels' | 'parties' | 'digest';
export type ModelPipeline = {
  status: 'done' | 'failed' | 'off';
  failed: ModelStep[];
};

export type IndexResult = {
  documentVersionId: string;
  clauses: number;
  entities: number;
  coverage: number;
  fallback: boolean;
  skipped?: string;
  modelTyped?: number;
  /** The model steps after cutting: done, or which ones failed (each is also a failed model-call event). */
  model?: ModelPipeline;
};

/** Removes every entity, then every clause, of a version. Each list is read in full first, so the loop ends. */
const deleteVersionRows = async (
  client: CoreApiClient,
  documentVersionId: string,
): Promise<void> => {
  const entityIds = (
    await pageAll((after) =>
      client
        .query({
          documentEntities: {
            __args: {
              filter: { documentVersionId: { eq: documentVersionId } },
              first: PAGE,
              after,
            },
            edges: { node: { id: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentEntities),
    )
  ).map((e) => e.node.id);
  for (let i = 0; i < entityIds.length; i += PAGE)
    await client.mutation({
      deleteDocumentEntities: {
        __args: { filter: { id: { in: entityIds.slice(i, i + PAGE) } } },
        id: true,
      },
    });
  const clauseIds = (
    await pageAll((after) =>
      client
        .query({
          documentClauses: {
            __args: {
              filter: { documentVersionId: { eq: documentVersionId } },
              first: PAGE,
              after,
            },
            edges: { node: { id: true } },
            pageInfo: PAGE_INFO,
          },
        })
        .then((r) => r.documentClauses),
    )
  ).map((e) => e.node.id);
  for (let i = 0; i < clauseIds.length; i += PAGE)
    await client.mutation({
      deleteDocumentClauses: {
        __args: { filter: { id: { in: clauseIds.slice(i, i + PAGE) } } },
        id: true,
      },
    });
};

/**
 * Cuts one stored .docx version into Document Clause and Document Entity records. Idempotent: a version that
 * already has clauses is left alone unless `force`, in which case the old rows are soft-deleted first.
 * Runs as the app; the version is immutable, so the clauses are too.
 */
/** Reads a stored version's bytes; the default goes to the bucket, tests hand in the file. */
export type LoadVersionBytes = (version: {
  storageKey: string;
  isLocked?: boolean | null;
}) => Promise<Uint8Array | Buffer>;

export const loadVersionBytesFromStorage: LoadVersionBytes = async (
  version,
) => {
  const storage = readStorageConfig();
  const object = await createS3Client(storage, 'internal').send(
    new GetObjectCommand({
      Bucket: version.isLocked ? storage.bucketSigned : storage.bucketVersions,
      Key: version.storageKey,
    }),
  );
  return readObjectBytes(object, version.storageKey);
};

export const indexVersionClauses = async (
  documentVersionId: string,
  force = false,
  client: CoreApiClient = new CoreApiClient({ runAs: 'application' }),
  loadBytes: LoadVersionBytes = loadVersionBytesFromStorage,
): Promise<IndexResult> => {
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
  const { storageKey, contractId } = version;
  // The contract's matter rides on every row written here so row-level walls set by matter reach them.
  const matterId = version.matterId ?? undefined;
  // A count of zero marks the version as seen, so the backfill (which walks versions with no count) drains.
  const skipAsSeen = async (skipped: string) => {
    if (version.clauseCount !== 0)
      await client.mutation({
        updateDocumentVersion: {
          __args: {
            id: documentVersionId,
            data: { clauseCount: 0, clauseCoverage: 0 },
          },
          id: true,
        },
      });
    return {
      documentVersionId,
      clauses: 0,
      entities: 0,
      coverage: 0,
      fallback: false,
      skipped,
    };
  };
  const kind = segmentableFile(version.fileType, version.fileName);
  if (!kind) return skipAsSeen('not a Word document or PDF');

  const existing = await client.query({
    documentClauses: {
      __args: {
        filter: { documentVersionId: { eq: documentVersionId } },
        first: 1,
      },
      edges: { node: { id: true } },
    },
  });
  const state = indexState(
    version.clauseCount,
    (existing.documentClauses?.edges ?? []).length > 0,
  );
  if (state === 'indexed' && !force)
    return {
      documentVersionId,
      clauses: version.clauseCount ?? 0,
      entities: 0,
      coverage: 0,
      fallback: false,
      skipped: 'already indexed',
    };
  // Indexed and forced, or left half-done by an earlier run (rows but no count): clear and cut again.
  if (state !== 'fresh') await deleteVersionRows(client, documentVersionId);

  const segmentation = await segmentDocument(
    await loadBytes({ storageKey, isLocked: version.isLocked }),
    kind,
  );
  // A PDF with no text layer is a scan: nothing to cut until it has been through OCR.
  if (!segmentation.plainText.trim())
    return skipAsSeen('no text layer (a scan needs OCR)');

  // A first subject for each clause from its heading; unheaded sub-clauses take the nearest ancestor's. The model
  // pass, when configured, replaces these with its own.
  const subjectByOrdinal = new Map<
    number,
    { subject: string; source: 'HEADING' | 'PARENT' }
  >();
  for (const c of segmentation.clauses) {
    const own = subjectFromHeading(c.heading);
    if (own) {
      subjectByOrdinal.set(c.ordinal, { subject: own, source: 'HEADING' });
      continue;
    }
    const inherited = [...segmentation.clauses]
      .reverse()
      .filter(
        (a) =>
          a.ordinal < c.ordinal &&
          a.level < c.level &&
          c.clausePath.startsWith(`${a.clausePath}.`),
      )
      .map((a) => subjectByOrdinal.get(a.ordinal))
      .find((s) => s !== undefined);
    if (inherited)
      subjectByOrdinal.set(c.ordinal, {
        subject: inherited.subject,
        source: 'PARENT',
      });
  }
  // Clauses in batches, keeping the ids so entities can point at them.
  const clauseIds: string[] = [];
  for (let i = 0; i < segmentation.clauses.length; i += BATCH) {
    const batch = segmentation.clauses.slice(i, i + BATCH);
    const created = await client.mutation({
      createDocumentClauses: {
        __args: {
          data: batch.map((c) => ({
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
            clauseType: c.clauseType,
            typeSource: 'RULES' as const,
            subject: subjectByOrdinal.get(c.ordinal)?.subject ?? '',
            subjectSource:
              subjectByOrdinal.get(c.ordinal)?.source ?? ('HEADING' as const),
            documentVersionId,
            contractId,
            matterId,
          })),
        },
        id: true,
        ordinal: true,
      },
    });
    const rows = created.createDocumentClauses ?? [];
    // Every entity must point at its clause; a short answer would leave facts unanchored without anyone noticing.
    if (rows.length !== batch.length)
      throw new Error(
        `createDocumentClauses returned ${rows.length} of ${batch.length} rows for ${documentVersionId}`,
      );
    const byOrdinal = new Map(rows.map((c) => [c.ordinal ?? -1, c.id]));
    for (const c of batch) {
      const id = byOrdinal.get(c.ordinal);
      if (!id)
        throw new Error(
          `createDocumentClauses returned no row for ordinal ${c.ordinal} of ${documentVersionId}`,
        );
      clauseIds[c.ordinal] = id;
    }
  }

  const entityRows = segmentation.clauses.flatMap((c) =>
    extractEntities(c.text, {
      preamble:
        c.ordinal === 0 ||
        c.clauseType === 'PARTIES' ||
        c.clausePath.startsWith('0'),
    }).map((e) => ({
      name:
        e.entityType === 'PARTY' && e.role
          ? `${e.value} (${e.role})`
          : e.entityType === 'DEFINED_TERM'
            ? `"${e.value}"`
            : e.value,
      entityType: e.entityType,
      value: e.value,
      normalizedValue: e.normalizedValue,
      entityRole: e.role ?? '',
      charStart: e.charStart,
      charEnd: e.charEnd,
      confidence: e.confidence,
      source: 'RULES' as const,
      documentClauseId: clauseIds[c.ordinal],
      documentVersionId,
      contractId,
      matterId,
    })),
  );
  for (let i = 0; i < entityRows.length; i += BATCH) {
    await client.mutation({
      createDocumentEntities: {
        __args: { data: entityRows.slice(i, i + BATCH) },
        id: true,
      },
    });
  }
  await client.mutation({
    updateDocumentVersion: {
      __args: {
        id: documentVersionId,
        data: {
          clauseCoverage: segmentation.coverage,
          clauseCount: segmentation.clauses.length,
        },
      },
      id: true,
    },
  });

  // With a model configured, type what the rules left as Other, resolve the parties and write the digest. Each
  // step fails on its own and is recorded as a failed model call, so a version whose digest failed can be told
  // apart from one that was never attempted. A model outage never fails the indexing itself.
  let modelTyped: number | undefined;
  const model: ModelPipeline = { status: 'off', failed: [] };
  const steps: [ModelStep, () => Promise<void>][] = [
    [
      'labels',
      async () => {
        const typed = await typeVersionClausesWithModel(
          documentVersionId,
          undefined,
          client,
        );
        if (typed.status === 'off') return;
        model.status = 'done';
        if (typed.status === 'done') modelTyped = typed.typed + typed.subjects;
      },
    ],
    [
      'parties',
      async () =>
        void (await resolveVersionParties(
          documentVersionId,
          undefined,
          client,
        )),
    ],
    [
      'digest',
      async () =>
        void (await digestVersion(
          documentVersionId,
          undefined,
          undefined,
          client,
        )),
    ],
  ];
  for (const [step, run] of steps) {
    if (step !== 'labels' && model.status === 'off') break;
    try {
      await run();
    } catch (error) {
      model.status = 'failed';
      model.failed.push(step);
      await recordDocumentEvent(
        {
          eventType: 'MODEL_CALL',
          name: `Model pass failed · ${step}`,
          actor: 'Twenty CLM',
          contractId,
          documentVersionId,
          detail: {
            purpose: step,
            provider: 'pipeline',
            model: '',
            ms: 0,
            ok: false,
            error: errorMessage(error).slice(0, 200),
            promptChars: 0,
            replyChars: 0,
            inputTokens: null,
            outputTokens: null,
          },
        },
        client,
      ).catch(() => undefined);
      // A provider named without a key fails every step the same way; one event says it.
      if (error instanceof ModelConfigurationError) break;
    }
  }
  return {
    documentVersionId,
    clauses: segmentation.clauses.length,
    entities: entityRows.length,
    coverage: segmentation.coverage,
    fallback: segmentation.fallback,
    ...(modelTyped === undefined ? {} : { modelTyped }),
    ...(model.status === 'off' ? {} : { model }),
  };
};
