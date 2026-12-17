import { type Workspace } from './twenty.ts';

export type ReadCounts = {
  pending: number;
  read: number;
  clausesOnly: number;
  needsOcr: number;
  failed: number;
};

export type ReadResponse = {
  model: 'on' | 'off';
  /** False when the workspace has not named its own entities: no counterparty will be proposed. */
  ourEntitiesSet?: boolean;
  processed: number;
  remaining: number;
  counts: ReadCounts;
  results: { file: string; readStatus: string; readNote: string }[];
};

export type ReadOptions = {
  retryFailed?: boolean;
  reread?: boolean;
  /** Files per call; each call must finish inside the function's 15 minutes. */
  perCall?: number;
  /** Wait between calls, so the reading stays inside the app's request budget. */
  paceMs?: number;
  log?: (line: string) => void;
  shouldStop?: () => boolean;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What reading would do: how many files wait, and whether a model is configured. Reads nothing. */
export const readPreview = (
  workspace: Workspace,
  runId: string,
  options: Pick<ReadOptions, 'retryFailed' | 'reread'> = {},
) =>
  workspace.route<ReadResponse>('migration/runs/read', {
    runId,
    dryRun: true,
    retryFailed: options.retryFailed,
    reread: options.reread,
  });

/** Reads a run's created files a few at a time until none wait, or a call makes no progress, or it is stopped. */
export const readRun = async (
  workspace: Workspace,
  runId: string,
  options: ReadOptions = {},
): Promise<ReadResponse> => {
  const log = options.log ?? (() => {});
  let last = await readPreview(workspace, runId, options);
  // A file coming back a second time in one session means the route is not moving on; stop rather than loop.
  const seen = new Set<string>();
  while (last.remaining > 0 && !options.shouldStop?.()) {
    last = await workspace.route<ReadResponse>('migration/runs/read', {
      runId,
      limit: options.perCall ?? 2,
      retryFailed: options.retryFailed,
      reread: options.reread,
    });
    for (const r of last.results)
      log(`${r.readStatus.padEnd(12)} ${r.file}  (${r.readNote})`);
    if (last.processed === 0 || last.results.every((r) => seen.has(r.file)))
      break;
    for (const r of last.results) seen.add(r.file);
    if (last.remaining > 0 && options.paceMs) await sleep(options.paceMs);
  }
  return last;
};

/** The counts as a line a person reads. */
export const readCountsText = (c: ReadCounts): string =>
  `Read: ${c.read} · clauses only: ${c.clausesOnly} · need OCR: ${c.needsOcr} · failed: ${c.failed} · waiting: ${c.pending}`;
