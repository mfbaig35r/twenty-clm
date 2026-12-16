import { type MigrationCounts } from 'src/types/migration-counts';
import { type MigrationItemRow } from 'src/types/migration-item-row';

const list = (items: readonly MigrationItemRow[]) =>
  items.map((i) => `- ${i.name}${i.reason ? `: ${i.reason}` : ''}`).join('\n');

/**
 * The reconciliation report of a run, in Markdown: counts in and out, then every file that did not become a new
 * contract, by name and reason, failures first. Created files are counted, not listed; they are the run's items.
 */
export const migrationReport = (
  run: { name: string; source: string },
  counts: MigrationCounts,
  items: readonly MigrationItemRow[],
): string => {
  const by = (outcome: MigrationItemRow['outcome']) =>
    items
      .filter((i) => i.outcome === outcome)
      .sort((a, b) => a.name.localeCompare(b.name));
  const scans = items
    .filter((i) => i.outcome === 'CREATED' && i.reading === 'PDF_SCAN')
    .sort((a, b) => a.name.localeCompare(b.name));
  const sections: string[] = [
    `# ${run.name}`,
    `Source: ${run.source}`,
    [
      `Files found: ${counts.filesFound}`,
      `Created: ${counts.created}`,
      `Duplicates: ${counts.duplicates}`,
      `Skipped: ${counts.skipped}`,
      `Failed: ${counts.failed}`,
      ...(counts.unaccounted
        ? [`Not yet accounted for: ${counts.unaccounted}`]
        : []),
    ].join('\n'),
    counts.reconciled
      ? 'Reconciled: every file found has an outcome.'
      : `Not reconciled: ${counts.unaccounted} of ${counts.filesFound} files have no outcome yet. Resume the run to finish them.`,
  ];
  const failed = by('FAILED');
  if (failed.length)
    sections.push(`## Failed (${failed.length})\n\n${list(failed)}`);
  if (scans.length)
    sections.push(
      `## Stored, but scanned: nothing read until OCR (${scans.length})\n\n${list(scans)}`,
    );
  const duplicates = by('DUPLICATE');
  if (duplicates.length)
    sections.push(
      `## Duplicates (${duplicates.length})\n\n${list(duplicates)}`,
    );
  const skipped = by('SKIPPED');
  if (skipped.length)
    sections.push(`## Skipped (${skipped.length})\n\n${list(skipped)}`);
  return `${sections.join('\n\n')}\n`;
};
