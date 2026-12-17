import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { type Workspace } from './twenty.ts';

const run = promisify(execFile);

/** Whether the OCR tools are on this machine; the reason to show when they are not. */
export const ocrToolsMissing = async (): Promise<string | null> => {
  for (const [tool, args] of [
    ['pdftoppm', ['-v']],
    ['tesseract', ['--version']],
  ] as const)
    try {
      await run(tool, [...args]);
    } catch {
      return `${tool} is not installed. On a Mac: brew install poppler tesseract (Linux: apt install poppler-utils tesseract-ocr).`;
    }
  return null;
};

/**
 * A scanned PDF's text: each page rendered at 300 dpi (pdftoppm) and read by tesseract, pages separated by a form
 * feed. Runs locally; the document does not leave the machine running the tool.
 */
export const ocrPdf = async (
  bytes: Uint8Array,
  language = 'eng',
): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'clm-ocr-'));
  try {
    await writeFile(join(dir, 'in.pdf'), bytes);
    await run(
      'pdftoppm',
      ['-r', '300', '-png', join(dir, 'in.pdf'), join(dir, 'page')],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    const pages = (await readdir(dir))
      .filter((f) => f.startsWith('page') && f.endsWith('.png'))
      .sort();
    const texts: string[] = [];
    for (const page of pages) {
      const { stdout } = await run(
        'tesseract',
        [join(dir, page), 'stdout', '-l', language],
        { maxBuffer: 64 * 1024 * 1024 },
      );
      texts.push(stdout);
    }
    return texts.join('\f');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

export type OcrOptions = {
  language?: string;
  log?: (line: string) => void;
  /** The OCR itself; the tests pass their own. */
  ocr?: (bytes: Uint8Array, language: string) => Promise<string>;
};

/**
 * OCR for a run's scans: each created file waiting for OCR is downloaded from the workspace (the stored copy, so the
 * source folder need not be at hand), read locally, and its text sent back for the app to cut into clauses. The
 * stored file is not changed. Afterwards the files wait to be read again (clm-migrate read).
 */
export const ocrRunScans = async (
  workspace: Workspace,
  runId: string,
  options: OcrOptions = {},
): Promise<{ done: number; empty: number; failed: number }> => {
  const log = options.log ?? (() => {});
  const ocr = options.ocr ?? ocrPdf;
  const language = options.language ?? 'eng';
  const data = await workspace.graphql<{
    migrationItems: {
      edges: { node: { name: string; documentVersionId: string | null } }[];
    };
  }>(
    `query ($runId: UUID!) { migrationItems(first: 200, filter: { migrationRunId: { eq: $runId }, readStatus: { eq: NEEDS_OCR } }) { edges { node { name documentVersionId } } } }`,
    { runId },
  );
  const result = { done: 0, empty: 0, failed: 0 };
  for (const { node } of data.migrationItems.edges) {
    if (!node.documentVersionId) continue;
    try {
      const link = await workspace.route<{ downloadUrl: string }>(
        'storage/sign-download',
        {
          documentVersionId: node.documentVersionId,
        },
      );
      const response = await fetch(link.downloadUrl);
      if (!response.ok) throw new Error(`download: ${response.status}`);
      const text = await ocr(
        new Uint8Array(await response.arrayBuffer()),
        language,
      );
      if (!text.replace(/\s+/g, '')) {
        result.empty += 1;
        log(`NO TEXT   ${node.name}  (OCR found nothing to read)`);
        continue;
      }
      const indexed = await workspace.route<{ clauses: number }>(
        'versions/ocr-text',
        {
          documentVersionId: node.documentVersionId,
          text,
          engine: 'tesseract',
        },
      );
      result.done += 1;
      log(`OCR       ${node.name}  (${indexed.clauses} clauses)`);
    } catch (error) {
      result.failed += 1;
      log(
        `FAILED    ${node.name}  (${error instanceof Error ? error.message : String(error)})`,
      );
    }
  }
  return result;
};
