import { describe, expect, it } from 'vitest';

import { proposeMapping } from '../mapping.ts';
import { readExportRows } from '../rows.ts';

const header = [
  'ID',
  'Contract Name',
  'Counterparty',
  'Status',
  'Expiration Date',
  'Value',
  'Document',
  'Region',
];

describe('readExportRows', () => {
  const rows = readExportRows(
    header,
    [
      [
        'C-1',
        'Northwind MSA',
        'Northwind Analytics, Inc.',
        'Active',
        '03/01/2027',
        '$80,000',
        'Contracts/Northwind MSA.pdf',
        'EMEA',
      ],
      [
        'C-2',
        'Lease',
        'Harbor LLC',
        'On hold',
        'TBD',
        '1.200.000,00',
        'lease.pdf',
        '',
      ],
      ['C-3', 'Old NDA', '', 'Expired', '', '', 'gone.docx', ''],
    ],
    proposeMapping(header),
    ['Contracts/Northwind MSA.pdf', 'A/lease.pdf', 'B/lease.pdf'],
  );

  it('sets what it can read on the contract and keeps the rest', () => {
    expect(rows[0]).toMatchObject({
      rowNumber: 2,
      externalId: 'C-1',
      counterparty: 'Northwind Analytics, Inc.',
      filePath: 'Contracts/Northwind MSA.pdf',
      contract: {
        name: 'Northwind MSA',
        status: 'ACTIVE',
        endDate: '2027-03-01',
        value: { amountMicros: 80_000_000_000, currencyCode: 'USD' },
      },
      problems: [],
      leftovers: [['Region', 'EMEA']],
    });
  });

  it('names every value it could not read, and a file it cannot place', () => {
    expect(rows[1]?.problems).toEqual([
      'status "On hold" is not one of ours',
      'end date "TBD" could not be read',
      'value "1.200.000,00" could not be read',
      'file "lease.pdf" matches 2 files by name',
    ]);
    expect(rows[1]?.filePath).toBeNull();
    expect(rows[2]).toMatchObject({
      filePath: null,
      missingFile: 'gone.docx',
      contract: { status: 'EXPIRED' },
    });
  });
});
