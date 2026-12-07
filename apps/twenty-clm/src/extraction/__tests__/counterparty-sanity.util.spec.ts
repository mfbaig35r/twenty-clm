import { describe, expect, it } from 'vitest';

import {
  counterpartyAutoAcceptable,
  isPlaceholderName,
  looksLikePerson,
} from 'src/extraction/counterparty-sanity.util';

describe('counterparty sanity', () => {
  it('refuses placeholders from blank forms', () => {
    for (const n of [
      '[Dealer]',
      '____________',
      '_______________',
      '[***]',
      'TBD',
      'Name of Purchaser',
      '[Insert name]',
      'Optionee',
      'the Holder',
    ])
      expect(isPlaceholderName(n), n).toBe(true);
    expect(isPlaceholderName('Wells Fargo Equipment Finance, Inc.')).toBe(
      false,
    );
  });
  it('tells people from organisations', () => {
    for (const [n, r] of [
      ['Gary Mittleman', 'employee'],
      ['Paul B. Middleton', ''],
      ['Gerard L. Conway, Jr.', 'executive'],
      ['Benjamin HAYCRAFT', 'employee'],
      ['Jos van der Hyden', ''],
    ])
      expect(looksLikePerson(n, r), n).toBe(true);
    for (const [n, r] of [
      ['Tech Opportunities LLC', 'buyer'],
      ['CVI Investments, Inc.', ''],
      ['968 Albany Shaker Road Associates, LLC', 'purchaser'],
      ['U.S. Department of Energy', 'guarantor'],
      ['New York State Energy Research and Development Authority', 'party'],
      ['Southern California Gas Company', 'investor'],
      ['Secretary of Energy', 'lender'],
    ])
      expect(looksLikePerson(n, r), n).toBe(false);
  });
  it('allows only organisations through auto-accept', () => {
    expect(
      counterpartyAutoAcceptable('Tech Opportunities LLC', 'buyer'),
    ).toEqual({ ok: true });
    expect(counterpartyAutoAcceptable('Gary Mittleman', 'employee')).toEqual({
      ok: false,
      reason: 'person',
    });
    expect(counterpartyAutoAcceptable('[Dealer]', '')).toEqual({
      ok: false,
      reason: 'placeholder',
    });
  });
});

it('treats bare roles such as Agency, Investor and Lender as placeholders', () => {
  for (const n of ['Agency', 'Investor', 'the Lender', 'Borrower', 'Bank'])
    expect(isPlaceholderName(n)).toBe(true);
  expect(isPlaceholderName('Silicon Valley Bank')).toBe(false);
  expect(isPlaceholderName('Federal Financing Bank')).toBe(false);
});
