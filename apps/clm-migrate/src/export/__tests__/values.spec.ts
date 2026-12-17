import { describe, expect, it } from 'vitest';

import {
  mapStatus,
  mapType,
  parseDate,
  parseDays,
  parseMoney,
  parseYesNo,
} from '../values.ts';

describe('export values', () => {
  it('reads dates as exports write them', () => {
    expect(parseDate('2024-03-01')).toBe('2024-03-01');
    expect(parseDate('03/01/2024')).toBe('2024-03-01');
    expect(parseDate('1 March 2024')).toBe('2024-03-01');
    expect(parseDate('March 1, 2024')).toBe('2024-03-01');
    expect(parseDate('45352')).toBe('2024-03-01');
    expect(parseDate('TBD')).toBeNull();
    expect(parseDate('02/30/2024')).toBeNull();
  });

  it('reads money, yes or no, and notice periods', () => {
    expect(parseMoney('$80,000')).toEqual({ amount: 80000, currency: 'USD' });
    expect(parseMoney('1,200,000 EUR')).toEqual({
      amount: 1200000,
      currency: 'EUR',
    });
    expect(parseMoney('48000')).toEqual({ amount: 48000, currency: null });
    expect(parseMoney('1.200.000,00')).toBeNull();
    expect(parseYesNo('Yes')).toBe(true);
    expect(parseYesNo('evergreen')).toBe(true);
    expect(parseYesNo('maybe')).toBeNull();
    expect(parseDays('90 days')).toBe(90);
    expect(parseDays('3 months')).toBe(90);
    expect(parseDays('two weeks')).toBeNull();
  });

  it('maps types and statuses to ours, or says it cannot', () => {
    expect(mapType('Mutual NDA')).toBe('NDA');
    expect(mapType('Statement of Work')).toBe('SOW');
    expect(mapType('Reseller')).toBe('OTHER');
    expect(mapStatus('Executed')).toBe('ACTIVE');
    expect(mapStatus('Expired')).toBe('EXPIRED');
    expect(mapStatus('On hold')).toBeNull();
  });
});
