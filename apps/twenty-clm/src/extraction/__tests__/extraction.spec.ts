import { describe, expect, it } from 'vitest';

import { parseProposals } from 'src/extraction/anthropic-provider';
import { coerceProposedValue } from 'src/extraction/coerce-proposed-value.util';
import { selectProvider } from 'src/extraction/select-provider';
import { parseDate, stubProvider } from 'src/extraction/stub-provider';

const MSA = `MASTER SERVICES AGREEMENT
This Master Services Agreement (the "Agreement") is entered into between Acme Corporation ("Customer") and Twenty CLM Sample Vendor Ltd ("Supplier").
1. Term. This Agreement commences on 1 January 2027 and continues for an initial term of two (2) years, renewing automatically for successive one-year periods unless either party gives ninety (90) days' written notice.
2. Fees. The total contract value is GBP 125,000.
3. Governing law. This Agreement is governed by the laws of England and Wales.`;

describe('stubProvider', () => {
  it('reads the plain clauses of standard paper, each with its quote', async () => {
    const proposals = await stubProvider.extract(MSA);
    const byField = Object.fromEntries(proposals.map((p) => [p.field, p]));
    expect(byField.governingLaw.value).toBe('England and Wales');
    expect(byField.noticePeriodDays.value).toBe('90');
    expect(byField.autoRenew.value).toBe('true');
    expect(byField.effectiveDate.value).toBe('2027-01-01');
    expect(byField.value.value).toBe('GBP 125000');
    expect(byField.counterpartyName.value).toBe('Acme Corporation');
    expect(byField.governingLaw.quote).toContain(
      'governed by the laws of England and Wales',
    );
    for (const p of proposals) expect(p.confidence).toBeLessThanOrEqual(0.7);
  });

  it('proposes nothing from text without those clauses', async () => {
    expect(await stubProvider.extract('Dear team, see attached.')).toEqual([]);
  });
});

describe('stubProvider on US-style paper', () => {
  const SUPPLY = `HYDROGEN SUPPLY AGREEMENT
This Hydrogen Supply Agreement (this "Agreement") is made and entered into as of March 1, 2024 (the "Effective Date"), by and between Plug Power Inc., a Delaware corporation ("Plug"), and Olin Corporation, a Virginia corporation ("Supplier").
1. Term. This Agreement shall commence on the Effective Date and continue until December 31, 2029, unless terminated earlier. Either party may terminate for convenience upon one hundred eighty (180) days' written notice.
3. Governing Law. This Agreement shall be governed by and construed in accordance with the laws of the State of New York.`;
  it('reads the start, the end, the notice and the state', async () => {
    const byField = Object.fromEntries(
      (await stubProvider.extract(SUPPLY)).map((p) => [p.field, p.value]),
    );
    expect(byField.effectiveDate).toBe('2024-03-01');
    expect(byField.endDate).toBe('2029-12-31');
    expect(byField.noticePeriodDays).toBe('180');
    expect(byField.governingLaw).toBe('New York');
  });
});

describe('parseDate', () => {
  it('handles the usual written forms', () => {
    expect(parseDate('1 January 2027')).toBe('2027-01-01');
    expect(parseDate('March 3rd, 2027')).toBe('2027-03-03');
    expect(parseDate('2027-12-31')).toBe('2027-12-31');
    expect(parseDate('soon')).toBeNull();
  });
});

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
  });
});

describe('parseProposals', () => {
  it('keeps well-formed proposals for known fields and drops the rest', () => {
    const reply =
      'Here you go:\n[{"field":"governingLaw","value":"Scotland","confidence":0.9,"quote":"laws of Scotland"},{"field":"madeUp","value":"x","confidence":1,"quote":"q"},{"field":"endDate","value":"2027-01-01","confidence":2,"quote":""}]';
    expect(parseProposals(reply)).toEqual([
      {
        field: 'governingLaw',
        value: 'Scotland',
        confidence: 0.9,
        quote: 'laws of Scotland',
      },
    ]);
    expect(parseProposals('no json here')).toEqual([]);
  });
});

describe('selectProvider', () => {
  it('is off by default, stub on request, and refuses anthropic without a key', () => {
    expect(selectProvider({})).toBeNull();
    expect(selectProvider({ AI_PROVIDER: 'stub' })?.name).toBe('stub');
    expect(() => selectProvider({ AI_PROVIDER: 'anthropic' })).toThrow(
      /AI_API_KEY/,
    );
    expect(
      selectProvider({
        AI_PROVIDER: 'anthropic',
        AI_API_KEY: 'k',
        AI_MODEL: 'm',
      }),
    ).toMatchObject({ name: 'anthropic', model: 'm' });
  });
});
