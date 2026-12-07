import { describe, expect, it } from 'vitest';

import { applyRenewalDecision } from 'src/utils/apply-renewal-decision.util';

describe('applyRenewalDecision', () => {
  const contract = {
    effectiveDate: '2026-01-01',
    endDate: '2027-01-01',
    noticePeriodDays: 90,
  };

  it('renewing rolls the end date forward by the current term', () => {
    expect(applyRenewalDecision('RENEW', contract)).toEqual({
      contractStatus: 'RENEWED',
      newEndDate: '2028-01-01',
      obligationOutcome: 'RENEWED',
    });
  });

  it('renewing honours an explicit new end date', () => {
    expect(
      applyRenewalDecision('RENEW', contract, '2027-06-30').newEndDate,
    ).toBe('2027-06-30');
  });

  it('falls back to one year when the term is unknown', () => {
    expect(
      applyRenewalDecision('RENEW', {
        effectiveDate: null,
        endDate: '2027-01-01',
        noticePeriodDays: null,
      }).newEndDate,
    ).toBe('2028-01-01');
  });

  it('refuses an unknown decision instead of terminating', () => {
    expect(() => applyRenewalDecision('EXTEND' as never, contract)).toThrow(
      /Unknown renewal decision/,
    );
  });

  it('renegotiating reopens and terminating ends', () => {
    expect(applyRenewalDecision('RENEGOTIATE', contract).contractStatus).toBe(
      'IN_NEGOTIATION',
    );
    expect(applyRenewalDecision('TERMINATE', contract).contractStatus).toBe(
      'TERMINATED',
    );
  });
});
