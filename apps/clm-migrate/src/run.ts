import { readFile } from 'node:fs/promises';

import { contractTitle } from './contract-title.ts';
import { type Workspace } from './twenty.ts';
import { type ItemRecord, type SurveyedFile } from './types.ts';

export type RunOptions = {
  name: string;
  source: string;
  /** Resume this run: files it already settled are left alone, failures are tried again. */
  resumeRunId?: string;
  /** Stop after this many files, for a trial run. */
  limit?: number;
  /** Wait between files, so the import and the indexing it sets off stay inside the app's budget. */
  paceMs?: number;
  log?: (line: string) => void;
  /** Checked between files; true stops the run cleanly, as Interrupted. */
  shouldStop?: () => boolean;
};

export type RunResult = {
  runId: string;
  counts: Record<string, number | boolean>;
  report: string;
  interrupted: boolean;
};

type StoredVersion = {
  id: string;
  name: string | null;
  sha256: string | null;
  contractId: string | null;
};

const SETTLED = new Set(['CREATED', 'DUPLICATE', 'SKIPPED']);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Stored versions with any of these hashes, so a file already in the workspace is linked, not stored again. */
export const storedVersionsBySha = async (
  workspace: Workspace,
  shas: readonly string[],
): Promise<Map<string, StoredVersion>> => {
  const found = new Map<string, StoredVersion>();
  for (let i = 0; i < shas.length; i += 100) {
    const data = await workspace.graphql<{
      documentVersions: { edges: { node: StoredVersion }[] };
    }>(
      `query ($shas: [String!]) { documentVersions(first: 200, filter: { sha256: { in: $shas } }) { edges { node { id name sha256 contractId } } } }`,
      { shas: shas.slice(i, i + 100) },
    );
    for (const { node } of data.documentVersions.edges)
      if (node.sha256 && !found.has(node.sha256)) found.set(node.sha256, node);
  }
  return found;
};

/** Paths a run has already settled, read from its items. */
export const settledPaths = async (
  workspace: Workspace,
  runId: string,
): Promise<Set<string>> => {
  const settled = new Set<string>();
  let after: string | null = null;
  for (;;) {
    const data: {
      migrationItems: {
        edges: { node: { name: string; outcome: string | null } }[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    } = await workspace.graphql(
      `query ($runId: UUID!, $after: String) { migrationItems(first: 200, after: $after, filter: { migrationRunId: { eq: $runId } }) { edges { node { name outcome } } pageInfo { hasNextPage endCursor } } }`,
      { runId, after },
    );
    for (const { node } of data.migrationItems.edges)
      if (node.outcome && SETTLED.has(node.outcome)) settled.add(node.name);
    if (!data.migrationItems.pageInfo.hasNextPage) break;
    after = data.migrationItems.pageInfo.endCursor;
  }
  return settled;
};

/**
 * Imports surveyed files into the workspace and accounts for each one as a Migration Item: created (a new contract
 * and version of unknown origin, surface Migration), a duplicate of a file already stored or earlier in the run
 * (linked, not stored again), skipped with its reason, or failed with its error. The run's counts and report come
 * from the app once the files are done; a stopped run is closed as Interrupted and can be resumed.
 */
export const runMigration = async (
  workspace: Workspace,
  files: readonly SurveyedFile[],
  options: RunOptions,
): Promise<RunResult> => {
  const log = options.log ?? (() => {});
  // On a resume the run's own name is used: the tool is not told it again.
  const { id: runId, name: runName } = await workspace.route<{
    id: string;
    name: string;
  }>(
    'migration/runs/start',
    options.resumeRunId
      ? { runId: options.resumeRunId, filesFound: files.length }
      : {
          name: options.name,
          source: options.source,
          sourceKind: 'FOLDER',
          filesFound: files.length,
        },
  );
  const settled = options.resumeRunId
    ? await settledPaths(workspace, runId)
    : new Set<string>();
  const pending = files.filter((f) => !settled.has(f.relativePath));
  const stored = await storedVersionsBySha(workspace, [
    ...new Set(pending.map((f) => f.sha256).filter((s): s is string => !!s)),
  ]);
  // Files stored earlier in this run, by hash, so a second copy is a duplicate of the first.
  const storedThisRun = new Map<
    string,
    { path: string; contractId: string; versionId: string }
  >();

  let processed = 0;
  let interrupted = false;
  for (const file of pending) {
    if (
      options.shouldStop?.() ||
      (options.limit !== undefined && processed >= options.limit)
    ) {
      interrupted = true;
      break;
    }
    const base: Omit<
      ItemRecord,
      'outcome' | 'reason' | 'contractId' | 'documentVersionId'
    > = {
      name: file.relativePath,
      sha256: file.sha256,
      sizeBytes: file.size,
      contentType: file.contentType,
      reading: file.reading,
    };
    let item: ItemRecord;
    const earlier = file.sha256 ? storedThisRun.get(file.sha256) : undefined;
    const before = file.sha256 ? stored.get(file.sha256) : undefined;
    if (file.skipReason) {
      item = {
        ...base,
        outcome: 'SKIPPED',
        reason: file.skipReason,
        contractId: null,
        documentVersionId: null,
      };
    } else if (earlier) {
      item = {
        ...base,
        outcome: 'DUPLICATE',
        reason: `same bytes as ${earlier.path}`,
        contractId: earlier.contractId,
        documentVersionId: earlier.versionId,
      };
    } else if (before) {
      item = {
        ...base,
        outcome: 'DUPLICATE',
        reason: `same bytes as the stored version ${before.name ?? before.id}`,
        contractId: before.contractId,
        documentVersionId: before.id,
      };
    } else {
      try {
        const created = await importFile(workspace, file, runName);
        item = { ...base, outcome: 'CREATED', reason: null, ...created };
        if (file.sha256)
          storedThisRun.set(file.sha256, {
            path: file.relativePath,
            contractId: created.contractId,
            versionId: created.documentVersionId,
          });
      } catch (error) {
        item = {
          ...base,
          outcome: 'FAILED',
          reason: (error instanceof Error
            ? error.message
            : String(error)
          ).slice(0, 500),
          contractId: null,
          documentVersionId: null,
        };
      }
    }
    await workspace.route('migration/items/record', { runId, items: [item] });
    processed += 1;
    log(
      `${item.outcome.padEnd(9)} ${file.relativePath}${item.reason ? `  (${item.reason})` : ''}`,
    );
    if (item.outcome === 'CREATED' && options.paceMs)
      await sleep(options.paceMs);
  }

  const finished = await workspace.route<{
    counts: RunResult['counts'];
    report: string;
  }>('migration/runs/finish', { runId, interrupted });
  return {
    runId,
    counts: finished.counts,
    report: finished.report,
    interrupted,
  };
};

/**
 * One file in: a contract named from the file (or from `contract`, what an export recorded for it), the upload, and
 * the version of unknown origin. A failure after the contract was made removes it again.
 */
export const importFile = async (
  workspace: Workspace,
  file: SurveyedFile,
  runName: string,
  fields: Record<string, unknown> = {},
  summary?: string,
): Promise<{ contractId: string; documentVersionId: string }> => {
  const contract = await workspace.graphql<{ createContract: { id: string } }>(
    `mutation ($data: ContractCreateInput!) { createContract(data: $data) { id } }`,
    {
      data: {
        name: contractTitle(file.relativePath),
        // Neither the status nor the type is known until the document is read; the field defaults would claim one.
        status: null,
        contractType: null,
        summary:
          summary ??
          `Migrated from ${file.relativePath} by the migration run "${runName}". Status, type and parties are not known until the document is read.`,
        ...fields,
      },
    },
  );
  const contractId = contract.createContract.id;
  try {
    const fileName = file.relativePath.split('/').pop() ?? file.relativePath;
    const upload = await workspace.route<{
      uploadUrl: string;
      storageKey: string;
    }>('storage/sign-upload', {
      contractId,
      fileName,
      contentType: file.contentType,
    });
    await workspace.put(
      upload.uploadUrl,
      new Uint8Array(await readFile(file.absolutePath)),
      file.contentType,
    );
    const version = await workspace.route<{ id: string }>('versions/create', {
      contractId,
      storageKey: upload.storageKey,
      fileName,
      contentType: file.contentType,
      source: 'UNKNOWN',
      authoringSurface: 'MIGRATION',
      note: `Migrated from ${file.relativePath}`,
    });
    return { contractId, documentVersionId: version.id };
  } catch (error) {
    // No version was stored: the empty contract would be a stray record, and a resumed run would make another.
    await workspace
      .graphql(`mutation ($id: UUID!) { deleteContract(id: $id) { id } }`, {
        id: contractId,
      })
      .catch(() => {});
    throw error;
  }
};
