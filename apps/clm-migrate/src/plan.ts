import { type SurveyedFile } from './types.ts';

/** What a run of this source would do, before anything is sent: the plan command's summary. */
export type Plan = {
  filesFound: number;
  toImport: number;
  pdfsWithText: number;
  scans: number;
  duplicatesWithin: { path: string; sameAs: string }[];
  skipped: { reason: string; paths: string[] }[];
  pages: number;
  /** Requests the import itself sends: create the contract, sign the upload, store the version, record the item. */
  importRequests: number;
  minutesAtPace: number;
};

/** Summarizes a surveyed source: what would be imported, what skipped and why, what is already a duplicate. */
export const plan = (files: readonly SurveyedFile[], paceMs: number): Plan => {
  const firstBySha = new Map<string, string>();
  const duplicatesWithin: Plan['duplicatesWithin'] = [];
  let toImport = 0;
  const skipped = new Map<string, string[]>();
  for (const f of files) {
    if (f.skipReason) {
      skipped.set(f.skipReason, [
        ...(skipped.get(f.skipReason) ?? []),
        f.relativePath,
      ]);
      continue;
    }
    const first = f.sha256 ? firstBySha.get(f.sha256) : undefined;
    if (first) {
      duplicatesWithin.push({ path: f.relativePath, sameAs: first });
      continue;
    }
    if (f.sha256) firstBySha.set(f.sha256, f.relativePath);
    toImport += 1;
  }
  const duplicatePaths = new Set(duplicatesWithin.map((d) => d.path));
  const imported = files.filter(
    (f) => !f.skipReason && !duplicatePaths.has(f.relativePath),
  );
  return {
    filesFound: files.length,
    toImport,
    pdfsWithText: imported.filter((f) => f.reading === 'PDF_TEXT').length,
    scans: imported.filter((f) => f.reading === 'PDF_SCAN').length,
    duplicatesWithin,
    skipped: [...skipped].map(([reason, paths]) => ({ reason, paths })),
    pages: imported.reduce((n, f) => n + (f.pages ?? 0), 0),
    importRequests: toImport * 4 + (files.length - toImport),
    minutesAtPace: Math.ceil((files.length * paceMs) / 60_000),
  };
};

/** The plan as a person reads it. */
export const planText = (p: Plan, source: string): string => {
  const lines = [
    `Source: ${source}`,
    `Files found: ${p.filesFound}`,
    `To import: ${p.toImport} (${p.toImport - p.pdfsWithText - p.scans} Word, ${p.pdfsWithText} PDF with text, ${p.scans} scanned PDF)`,
    `Duplicates within the source: ${p.duplicatesWithin.length}`,
    `Skipped: ${p.skipped.reduce((n, s) => n + s.paths.length, 0)}`,
  ];
  for (const s of p.skipped) lines.push(`  ${s.reason}: ${s.paths.length}`);
  if (p.scans)
    lines.push(
      `Scans are stored as they are but nothing is read from them until OCR: ${p.scans} file(s).`,
    );
  lines.push(
    `Estimated import time at the current pace: about ${p.minutesAtPace} minute(s). Reading the documents (clauses, parties, proposals) runs after and is not in this estimate.`,
    'Files already stored in the workspace are found during the run and recorded as duplicates.',
  );
  return lines.join('\n');
};
