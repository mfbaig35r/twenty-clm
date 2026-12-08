import { describe, expect, it } from 'vitest';

import {
  daysBetween,
  renewalWindow,
  type RenewalContract,
} from 'src/portfolio/renewal-window.util';

const contract = (over: Partial<RenewalContract>): RenewalContract => ({
  id: 'c1',
  name: 'Contract',
  status: 'ACTIVE',
  endDate: null,
  noticePeriodDays: null,
  autoRenew: false,
  counterparty: null,
  ...over,
});

describe('renewalWindow', () => {
  const today = '2026-12-07';

  it('reports a notice and an expiry inside the window, in date order', () => {
    const { deadlines } = renewalWindow(
      [
        contract({
          id: 'psa',
          name: 'PSA',
          endDate: '2027-02-15',
          noticePeriodDays: 60,
        }),
      ],
      today,
      90,
    );
    expect(
      deadlines.map((d) => [d.kind, d.due_date, d.days_until, d.timing]),
    ).toEqual([
      ['notice', '2026-12-17', 10, 'upcoming'],
      ['expiry', '2027-02-15', 70, 'upcoming'],
    ]);
  });

  it('reports a missed notice while the contract still runs, and no expiry for an auto-renewing one', () => {
    const { deadlines } = renewalWindow(
      [
        contract({
          id: 'sub',
          name: 'Sublease',
          endDate: '2027-03-01',
          noticePeriodDays: 90,
          autoRenew: true,
        }),
      ],
      today,
      90,
    );
    expect(deadlines).toHaveLength(1);
    expect(deadlines[0]).toMatchObject({
      kind: 'notice',
      due_date: '2026-12-01',
      days_until: -6,
      timing: 'missed',
      auto_renew: true,
    });
  });

  it('leaves deadlines outside the window out and keeps the count of unscheduled contracts', () => {
    const { deadlines, unscheduled } = renewalWindow(
      [
        contract({
          id: 'far',
          name: 'Far',
          endDate: '2027-06-30',
          noticePeriodDays: 90,
        }),
        contract({ id: 'none', name: 'No date' }),
        contract({ id: 'none2', name: 'No date either', noticePeriodDays: 60 }),
      ],
      today,
      90,
    );
    expect(deadlines).toEqual([]);
    expect(unscheduled.map((u) => u.id)).toEqual(['none', 'none2']);
  });

  it('flags an end date before the effective date as defective instead of scheduling it', () => {
    const { deadlines, defective } = renewalWindow(
      [contract({ id: 'sep', name: 'Separation', endDate: '2023-04-01' })],
      today,
      90,
      ['notice', 'expiry'],
      { sep: '2023-05-01' },
    );
    expect(deadlines).toEqual([]);
    expect(defective[0].reason).toBe(
      'end date 2023-04-01 precedes effective date 2023-05-01',
    );
  });

  it('filters by kind', () => {
    const { deadlines } = renewalWindow(
      [
        contract({
          id: 'psa',
          name: 'PSA',
          endDate: '2027-01-31',
          noticePeriodDays: 30,
        }),
      ],
      today,
      90,
      ['expiry'],
    );
    expect(deadlines.map((d) => d.kind)).toEqual(['expiry']);
  });

  it('counts calendar days in UTC', () => {
    expect(daysBetween('2026-12-07', '2026-12-17')).toBe(10);
    expect(daysBetween('2026-12-07', '2026-12-01')).toBe(-6);
  });
});
