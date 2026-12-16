import { describe, expect, it } from 'vitest';

import { migrationCounts } from 'src/migration/migration-counts.util';
import { migrationReport } from 'src/migration/migration-report.util';
import { type MigrationItemRow } from 'src/types/migration-item-row';

describe('migrationReport', () => {
  const items: MigrationItemRow[] = [
    {
      name: 'Legal/MSA.docx',
      outcome: 'CREATED',
      reason: null,
      reading: 'WORD',
    },
    {
      name: 'Legal/Lease.pdf',
      outcome: 'CREATED',
      reason: null,
      reading: 'PDF_SCAN',
    },
    {
      name: 'Old/MSA copy.docx',
      outcome: 'DUPLICATE',
      reason: 'same bytes as Legal/MSA.docx',
      reading: 'WORD',
    },
    {
      name: 'Budget.xlsx',
      outcome: 'SKIPPED',
      reason: 'not a Word document or PDF',
      reading: 'OTHER',
    },
    {
      name: 'Huge.pdf',
      outcome: 'FAILED',
      reason: 'upload timed out',
      reading: 'PDF_TEXT',
    },
  ];

  it('states the counts and lists every file that did not become a contract', () => {
    const report = migrationReport(
      { name: 'Shared drive, Dec 2026', source: '/Volumes/Legal' },
      migrationCounts(5, items),
      items,
    );
    expect(report).toContain(
      'Files found: 5\nCreated: 2\nDuplicates: 1\nSkipped: 1\nFailed: 1',
    );
    expect(report).toContain('Reconciled: every file found has an outcome.');
    expect(report).toContain('## Failed (1)\n\n- Huge.pdf: upload timed out');
    expect(report).toContain('- Legal/Lease.pdf');
    expect(report).toContain(
      '- Old/MSA copy.docx: same bytes as Legal/MSA.docx',
    );
    expect(report).toContain('- Budget.xlsx: not a Word document or PDF');
    expect(report).not.toContain('- Legal/MSA.docx');
    expect(report.indexOf('## Failed')).toBeLessThan(
      report.indexOf('## Skipped'),
    );
  });

  it('says what is left when the run is not reconciled', () => {
    const report = migrationReport(
      { name: 'Run', source: 'x' },
      migrationCounts(7, items),
      items,
    );
    expect(report).toContain('Not yet accounted for: 2');
    expect(report).toContain(
      'Not reconciled: 2 of 7 files have no outcome yet.',
    );
  });
});
