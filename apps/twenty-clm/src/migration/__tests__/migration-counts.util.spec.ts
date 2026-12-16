import { describe, expect, it } from 'vitest';

import { migrationCounts } from 'src/migration/migration-counts.util';
import { type MigrationItemRow } from 'src/types/migration-item-row';

const item = (
  name: string,
  outcome: MigrationItemRow['outcome'],
  reading: MigrationItemRow['reading'] = 'WORD',
): MigrationItemRow => ({ name, outcome, reason: null, reading });

describe('migrationCounts', () => {
  it('reconciles when every file found has one outcome', () => {
    const counts = migrationCounts(4, [
      item('a.docx', 'CREATED'),
      item('b.pdf', 'CREATED', 'PDF_SCAN'),
      item('copy of a.docx', 'DUPLICATE'),
      item('.DS_Store', 'SKIPPED', 'OTHER'),
    ]);
    expect(counts).toMatchObject({
      created: 2,
      duplicates: 1,
      skipped: 1,
      failed: 0,
      scans: 1,
      unaccounted: 0,
      reconciled: true,
    });
  });

  it('stays open while files are missing or undecided', () => {
    const counts = migrationCounts(3, [
      item('a.docx', 'CREATED'),
      item('b.docx', null),
    ]);
    expect(counts.unaccounted).toBe(2);
    expect(counts.reconciled).toBe(false);
  });
});
