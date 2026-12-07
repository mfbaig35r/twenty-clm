import { describe, expect, it } from 'vitest';

import { computeContractDeadlines } from 'src/utils/compute-contract-deadlines.util';

describe('computeContractDeadlines', () => {
  it('derives the notice deadline from the end date and notice period', () => {
    expect(
      computeContractDeadlines({
        endDate: '2027-03-31',
        noticePeriodDays: 90,
        autoRenew: true,
      }),
    ).toEqual([{ kind: 'RENEWAL_NOTICE', dueDate: '2026-12-31' }]);
  });

  it('adds an expiry for fixed-term contracts', () => {
    expect(
      computeContractDeadlines({
        endDate: '2027-03-31',
        noticePeriodDays: 30,
        autoRenew: false,
      }),
    ).toEqual([
      { kind: 'RENEWAL_NOTICE', dueDate: '2027-03-01' },
      { kind: 'EXPIRY', dueDate: '2027-03-31' },
    ]);
  });

  it('returns nothing without an end date', () => {
    expect(
      computeContractDeadlines({
        endDate: null,
        noticePeriodDays: 90,
        autoRenew: false,
      }),
    ).toEqual([]);
  });
});
