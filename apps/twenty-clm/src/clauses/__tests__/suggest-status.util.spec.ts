import { describe, expect, it } from 'vitest';

import { suggestStatus } from 'src/clauses/suggest-status.util';

const body = 'The parties agree as follows. '.repeat(30);
const today = '2026-12-18';

describe('suggestStatus', () => {
  it('reads a draft, an expired contract and a signed one', () => {
    expect(
      suggestStatus({
        text: `DRAFT 2/14\n${body}`,
        signedVersion: false,
        endDate: null,
        today,
      })?.value,
    ).toBe('DRAFT');
    expect(
      suggestStatus({
        text: `${body}By: /s/ Jane Roe`,
        signedVersion: false,
        endDate: '2020-01-31',
        today,
      }),
    ).toMatchObject({
      value: 'EXPIRED',
      quote: 'The end date, 2020-01-31, has passed',
    });
    expect(
      suggestStatus({
        text: `${body}By: /s/ Jane Roe`,
        signedVersion: false,
        endDate: '2028-01-31',
        today,
      }),
    ).toMatchObject({
      value: 'ACTIVE',
      quote: 'Signed (/s/ Jane Roe); the end date, 2028-01-31, is ahead',
    });
  });

  it('trusts a version stored as signed over a draft marking, and says nothing without signs', () => {
    expect(
      suggestStatus({
        text: `Form of Agreement\n${body}`,
        signedVersion: true,
        endDate: null,
        today,
      })?.value,
    ).toBe('ACTIVE');
    expect(
      suggestStatus({ text: body, signedVersion: false, endDate: null, today }),
    ).toBeNull();
  });

  it('names the signer without the label after it, and does not take "executed" alone as signed', () => {
    expect(
      suggestStatus({
        text: `${body}By: /s/ Jane Roe\nName: Jane Roe`,
        signedVersion: false,
        endDate: null,
        today,
      })?.quote,
    ).toBe('Signed (/s/ Jane Roe); no end date read');
    expect(
      suggestStatus({
        text: `${body}This Agreement may be executed in counterparts.`,
        signedVersion: false,
        endDate: null,
        today,
      }),
    ).toBeNull();
  });
});
