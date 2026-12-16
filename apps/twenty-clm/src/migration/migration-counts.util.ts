import { type MigrationCounts } from 'src/types/migration-counts';
import { type MigrationItemRow } from 'src/types/migration-item-row';

/**
 * Counts a run's items by outcome. The run reconciles when every file found has exactly one item with an
 * outcome; an item without one, or a file never recorded, leaves it open.
 */
export const migrationCounts = (
  filesFound: number,
  items: readonly MigrationItemRow[],
): MigrationCounts => {
  const count = (outcome: MigrationItemRow['outcome']) =>
    items.filter((i) => i.outcome === outcome).length;
  const created = count('CREATED');
  const duplicates = count('DUPLICATE');
  const skipped = count('SKIPPED');
  const failed = count('FAILED');
  const decided = created + duplicates + skipped + failed;
  const unaccounted = Math.max(0, filesFound - decided);
  return {
    filesFound,
    recorded: items.length,
    created,
    duplicates,
    skipped,
    failed,
    unaccounted,
    scans: items.filter(
      (i) => i.outcome === 'CREATED' && i.reading === 'PDF_SCAN',
    ).length,
    reconciled: decided === filesFound && items.length === filesFound,
  };
};
