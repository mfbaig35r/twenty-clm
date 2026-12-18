import { contractTitle } from '../contract-title.ts';
import { importFile, settledPaths, storedVersionsBySha } from '../run.ts';
import { type Workspace } from '../twenty.ts';
import { type ItemRecord, type SurveyedFile } from '../types.ts';
import { type ExportRow } from './rows.ts';

export type ExportRunOptions = {
  name: string;
  /** The export as given: the spreadsheet and the folder of its files. */
  source: string;
  resumeRunId?: string;
  limit?: number;
  paceMs?: number;
  log?: (line: string) => void;
  shouldStop?: () => boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A row's item name: its spreadsheet row and what it is called, unique within the export. */
export const rowItemName = (row: ExportRow) =>
  `row ${row.rowNumber} · ${row.label}`;

/** The contract's summary: where it came from, what the export said that has no field, what could not be read. */
export const rowSummary = (row: ExportRow, exportName: string): string =>
  [
    `Migrated from ${exportName}, row ${row.rowNumber}${row.externalId ? ` (id ${row.externalId})` : ''}.`,
    row.leftovers.length
      ? `Other fields from the export: ${row.leftovers.map(([k, v]) => `${k}: ${v}`).join('; ')}.`
      : '',
    row.problems.length
      ? `Not read from the export: ${row.problems.join('; ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

/** The company a row names: an existing one of that name when there is exactly one, else a new one; null when several. */
const companyFor = async (
  workspace: Workspace,
  name: string,
  cache: Map<string, string | null>,
): Promise<string | null> => {
  const key = name.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;
  const found = await workspace.graphql<{
    companies: { edges: { node: { id: string } }[] };
  }>(
    `query ($name: String!) { companies(first: 2, filter: { name: { ilike: $name } }) { edges { node { id } } } }`,
    { name: name.trim().replace(/[%_]/g, '\\$&') },
  );
  let id: string | null;
  if (found.companies.edges.length === 1)
    id = found.companies.edges[0]?.node.id ?? null;
  else if (found.companies.edges.length === 0)
    id = (
      await workspace.graphql<{ createCompany: { id: string } }>(
        `mutation ($name: String!) { createCompany(data: { name: $name }) { id } }`,
        { name: name.trim() },
      )
    ).createCompany.id;
  else id = null;
  cache.set(key, id);
  return id;
};

/**
 * Imports an old CLM's export: one contract per row with the values the export recorded set on it, its file as the
 * contract's version when the folder holds it, and the folder's other files imported as files. Every row and every
 * file no row names is accounted for as a Migration Item, so the reconciliation covers both. A row whose file is
 * already stored is a duplicate, linked rather than created again. Stops cleanly and resumes like a folder run.
 */
export const runExport = async (
  workspace: Workspace,
  rows: readonly ExportRow[],
  files: ReadonlyMap<string, SurveyedFile>,
  unreferenced: readonly SurveyedFile[],
  options: ExportRunOptions,
) => {
  const log = options.log ?? (() => {});
  const total = rows.length + unreferenced.length;
  const { id: runId, name: runName } = await workspace.route<{
    id: string;
    name: string;
  }>(
    'migration/runs/start',
    options.resumeRunId
      ? { runId: options.resumeRunId, filesFound: total }
      : {
          name: options.name,
          source: options.source,
          sourceKind: 'CLM_EXPORT',
          filesFound: total,
        },
  );
  const settled = options.resumeRunId
    ? await settledPaths(workspace, runId)
    : new Set<string>();
  const shas = [
    ...new Set(
      [
        ...rows.map((r) => (r.filePath ? files.get(r.filePath)?.sha256 : null)),
        ...unreferenced.map((f) => f.sha256),
      ].filter((s): s is string => !!s),
    ),
  ];
  const stored = await storedVersionsBySha(workspace, shas);
  const companies = new Map<string, string | null>();
  const exportName = options.source.split(' + ')[0] ?? options.source;

  let processed = 0;
  let interrupted = false;
  const stop = () =>
    options.shouldStop?.() ||
    (options.limit !== undefined && processed >= options.limit);
  const record = async (item: ItemRecord) => {
    await workspace.route('migration/items/record', { runId, items: [item] });
    processed += 1;
    log(
      `${item.outcome.padEnd(9)} ${item.name}${item.reason ? `  (${item.reason})` : ''}`,
    );
  };

  for (const row of rows) {
    const name = rowItemName(row);
    if (settled.has(name)) continue;
    if (stop()) {
      interrupted = true;
      break;
    }
    const file = row.filePath ? (files.get(row.filePath) ?? null) : null;
    const usable = file && !file.skipReason ? file : null;
    const base = {
      name,
      sha256: file?.sha256 ?? null,
      sizeBytes: file?.size ?? 0,
      contentType: file?.contentType ?? 'application/octet-stream',
      reading: usable ? usable.reading : ('OTHER' as const),
    };
    const already = usable?.sha256 ? stored.get(usable.sha256) : undefined;
    if (already) {
      await record({
        ...base,
        outcome: 'DUPLICATE',
        reason: `its file is already stored as ${already.name ?? already.id}`,
        contractId: already.contractId,
        documentVersionId: already.id,
      });
      continue;
    }
    const notes = [
      ...row.problems,
      ...(row.missingFile
        ? [`its file "${row.missingFile}" is not in the folder`]
        : []),
      ...(file?.skipReason
        ? [`its file was not imported: ${file.skipReason}`]
        : []),
      ...(!row.filePath && !row.missingFile
        ? ['no document in the export']
        : []),
    ];
    try {
      const counterpartyId = row.counterparty
        ? await companyFor(workspace, row.counterparty, companies)
        : null;
      if (row.counterparty && !counterpartyId)
        notes.push(
          `counterparty "${row.counterparty}" matches several companies`,
        );
      const fields = {
        name: contractTitle(row.label),
        ...row.contract,
        ...(counterpartyId ? { counterpartyId } : {}),
      };
      const summary = rowSummary(row, exportName);
      let created: { contractId: string; documentVersionId: string | null };
      if (usable) {
        created = await importFile(workspace, usable, runName, fields, summary);
        if (usable.sha256)
          stored.set(usable.sha256, {
            id: created.documentVersionId as string,
            name: usable.relativePath,
            sha256: usable.sha256,
            contractId: created.contractId,
          });
      } else {
        const made = await workspace.graphql<{
          createContract: { id: string };
        }>(
          `mutation ($data: ContractCreateInput!) { createContract(data: $data) { id } }`,
          { data: { status: null, contractType: null, ...fields, summary } },
        );
        created = {
          contractId: made.createContract.id,
          documentVersionId: null,
        };
      }
      await record({
        ...base,
        outcome: 'CREATED',
        reason: notes.length ? notes.join('; ') : null,
        ...created,
      });
      if (usable && options.paceMs) await sleep(options.paceMs);
    } catch (error) {
      await record({
        ...base,
        outcome: 'FAILED',
        reason: (error instanceof Error ? error.message : String(error)).slice(
          0,
          500,
        ),
        contractId: null,
        documentVersionId: null,
      });
    }
  }

  for (const file of interrupted ? [] : unreferenced) {
    if (settled.has(file.relativePath)) continue;
    if (stop()) {
      interrupted = true;
      break;
    }
    const base = {
      name: file.relativePath,
      sha256: file.sha256,
      sizeBytes: file.size,
      contentType: file.contentType,
      reading: file.reading,
    };
    const already = file.sha256 ? stored.get(file.sha256) : undefined;
    if (file.skipReason) {
      await record({
        ...base,
        outcome: 'SKIPPED',
        reason: `not named by any row; ${file.skipReason}`,
        contractId: null,
        documentVersionId: null,
      });
      continue;
    }
    if (already) {
      await record({
        ...base,
        outcome: 'DUPLICATE',
        reason: `not named by any row; same bytes as ${already.name ?? already.id}`,
        contractId: already.contractId,
        documentVersionId: already.id,
      });
      continue;
    }
    try {
      const created = await importFile(workspace, file, runName);
      if (file.sha256)
        stored.set(file.sha256, {
          id: created.documentVersionId,
          name: file.relativePath,
          sha256: file.sha256,
          contractId: created.contractId,
        });
      await record({
        ...base,
        outcome: 'CREATED',
        reason: 'not named by any row of the export',
        ...created,
      });
      if (options.paceMs) await sleep(options.paceMs);
    } catch (error) {
      await record({
        ...base,
        outcome: 'FAILED',
        reason: (error instanceof Error ? error.message : String(error)).slice(
          0,
          500,
        ),
        contractId: null,
        documentVersionId: null,
      });
    }
  }

  const finished = await workspace.route<{
    counts: Record<string, number | boolean>;
    report: string;
  }>('migration/runs/finish', { runId, interrupted });
  return {
    runId,
    counts: finished.counts,
    report: finished.report,
    interrupted,
  };
};
