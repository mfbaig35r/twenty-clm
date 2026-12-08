import { describe, expect, it } from 'vitest';

import {
  microsToDecimal,
  sumByCurrency,
  toMoney,
} from 'src/portfolio/money.util';

describe('money', () => {
  it('converts micros to a decimal string in major units', () => {
    expect(microsToDecimal('3086711772120000')).toBe('3086711772.12');
    expect(microsToDecimal(2_000_000_000_000)).toBe('2000000.00');
    expect(microsToDecimal('1')).toBe('0.00');
    expect(microsToDecimal('-1500000')).toBe('-1.50');
  });

  it('treats null, empty and zero as no value', () => {
    expect(toMoney(null)).toBeNull();
    expect(toMoney({ amountMicros: 0, currencyCode: 'USD' })).toBeNull();
    expect(toMoney({ amountMicros: '', currencyCode: 'USD' })).toBeNull();
    expect(toMoney({ amountMicros: '2500000', currencyCode: 'EUR' })).toEqual({
      amount: '2.50',
      currency: 'EUR',
    });
  });

  it('sums per currency exactly and counts what has no value', () => {
    const { totals, withoutValue } = sumByCurrency([
      { amountMicros: '1000000', currencyCode: 'USD' },
      { amountMicros: 2_500_000, currencyCode: 'USD' },
      { amountMicros: '2000000000000', currencyCode: 'EUR' },
      { amountMicros: null, currencyCode: 'USD' },
      null,
      { amountMicros: '10', currencyCode: null },
    ]);
    expect(totals).toEqual([
      { currency: 'EUR', contracts: 1, total: '2000000.00' },
      { currency: 'UNKNOWN', contracts: 1, total: '0.00' },
      { currency: 'USD', contracts: 2, total: '3.50' },
    ]);
    expect(withoutValue).toBe(2);
  });
});
