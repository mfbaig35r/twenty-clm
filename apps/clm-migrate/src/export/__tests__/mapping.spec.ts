import { describe, expect, it } from 'vitest';

import { proposeMapping } from '../mapping.ts';

describe('proposeMapping', () => {
  it('reads a typical CLM export header, each field once', () => {
    expect(
      proposeMapping([
        'Contract ID',
        'Contract Name',
        'Counterparty',
        'Contract Type',
        'Status',
        'Effective Date',
        'Expiration Date',
        'Total Contract Value',
        'Currency',
        'Notice Period',
        'Auto Renew',
        'Governing Law',
        'Document',
        'Business Owner',
      ]),
    ).toEqual({
      'Contract ID': 'externalId',
      'Contract Name': 'name',
      Counterparty: 'counterparty',
      'Contract Type': 'contractType',
      Status: 'status',
      'Effective Date': 'effectiveDate',
      'Expiration Date': 'endDate',
      'Total Contract Value': 'value',
      Currency: 'currency',
      'Notice Period': 'noticePeriodDays',
      'Auto Renew': 'autoRenew',
      'Governing Law': 'governingLaw',
      Document: 'file',
      'Business Owner': null,
    });
  });
});
