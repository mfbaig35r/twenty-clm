import { describe, expect, it } from 'vitest';

import { coerceProposedValue } from 'src/extraction/coerce-proposed-value.util';

describe('coerceProposedValue', () => {
  it('shapes values for the contract fields and refuses what it cannot', () => {
    expect(coerceProposedValue('endDate', '31 December 2027')).toEqual({
      patch: { endDate: '2027-12-31' },
    });
    expect(coerceProposedValue('noticePeriodDays', '90 days')).toEqual({
      patch: { noticePeriodDays: 90 },
    });
    expect(coerceProposedValue('autoRenew', 'true')).toEqual({
      patch: { autoRenew: true },
    });
    expect(coerceProposedValue('value', 'GBP 125000')).toEqual({
      patch: { value: { amountMicros: 125_000_000_000, currencyCode: 'GBP' } },
    });
    expect(coerceProposedValue('value', '£1,500.50')).toEqual({
      patch: { value: { amountMicros: 1_500_500_000, currencyCode: 'GBP' } },
    });
    expect(coerceProposedValue('effectiveDate', 'whenever')).toEqual({
      error: '"whenever" is not a date',
    });
    // The prompts ask for an ISO currency; a bare number is refused rather than guessed as pounds.
    expect(coerceProposedValue('value', '125000')).toEqual({
      error: '"125000" has no ISO currency',
    });
    expect(coerceProposedValue('value', '125000 USD')).toEqual({
      patch: { value: { amountMicros: 125_000_000_000, currencyCode: 'USD' } },
    });
  });
});

describe('coerceProposedValue for a status', () => {
  it('takes our statuses in any case or spacing, and refuses others', () => {
    expect(coerceProposedValue('status', 'expired')).toEqual({
      patch: { status: 'EXPIRED' },
    });
    expect(coerceProposedValue('status', 'Out for signature')).toEqual({
      patch: { status: 'OUT_FOR_SIGNATURE' },
    });
    expect(coerceProposedValue('status', 'On hold')).toHaveProperty('error');
  });
});
