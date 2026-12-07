import { describe, expect, it } from 'vitest';

import { buildTemplateContext } from 'src/utils/build-template-context.util';

describe('buildTemplateContext', () => {
  it('formats names, money and dates for a contract', () => {
    const context = buildTemplateContext(
      {
        name: 'Acme MSA',
        contractType: 'MSA',
        value: { amountMicros: 125000_000000, currencyCode: 'GBP' },
        effectiveDate: '2027-01-01',
        endDate: '2028-12-31',
        noticePeriodDays: 90,
        autoRenew: true,
        governingLaw: 'England and Wales',
        summary: null,
        counterparty: { name: 'Acme Corporation' },
        counterpartyContact: { name: { firstName: 'Jane', lastName: 'Doe' } },
        owner: { name: { firstName: 'Tim', lastName: 'Apple' } },
      },
      new Date('2026-12-04T12:00:00Z'),
    );
    expect(context).toMatchObject({
      contract_title: 'Acme MSA',
      contract_type: 'Master services agreement',
      counterparty: 'Acme Corporation',
      counterparty_contact: 'Jane Doe',
      owner: 'Tim Apple',
      value: 'GBP 125,000',
      currency: 'GBP',
      effective_date: '1 January 2027',
      end_date: '31 December 2028',
      notice_period_days: '90',
      auto_renew: 'automatically renews',
      governing_law: 'England and Wales',
      today: '4 December 2026',
    });
  });

  it('never leaks undefined', () => {
    const context = buildTemplateContext({
      name: null,
      contractType: null,
      value: null,
      effectiveDate: null,
      endDate: null,
      noticePeriodDays: null,
      autoRenew: null,
      governingLaw: null,
      summary: null,
      counterparty: null,
      counterpartyContact: null,
      owner: null,
    });
    expect(Object.values(context).every((v) => typeof v === 'string')).toBe(
      true,
    );
    expect(context.contract_type).toBe('Agreement');
  });
});
