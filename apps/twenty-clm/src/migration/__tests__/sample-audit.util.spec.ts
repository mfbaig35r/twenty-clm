import { describe, expect, it } from 'vitest';

import { sampleAudit } from 'src/migration/sample-audit.util';

const statuses = (accepted: number, rejected: number, open: number) => [
  ...Array(accepted).fill('ACCEPTED'),
  ...Array(rejected).fill('REJECTED'),
  ...Array(open).fill('PROPOSED'),
];

describe('sampleAudit', () => {
  it('allows the rest once ten are decided and nine in ten were right', () => {
    expect(sampleAudit(statuses(10, 0, 10))).toMatchObject({
      decided: 10,
      accuracy: 1,
      allowsRest: true,
    });
    expect(sampleAudit(statuses(18, 2, 0))).toMatchObject({
      accuracy: 0.9,
      allowsRest: true,
    });
  });

  it('holds back while too few are decided or too many were wrong', () => {
    expect(sampleAudit(statuses(9, 0, 11)).allowsRest).toBe(false);
    expect(sampleAudit(statuses(17, 3, 0)).allowsRest).toBe(false);
    expect(sampleAudit(statuses(0, 0, 20))).toMatchObject({
      accuracy: null,
      allowsRest: false,
    });
  });

  it('asks for the whole sample when it is smaller than ten', () => {
    expect(sampleAudit(statuses(4, 0, 1)).allowsRest).toBe(false);
    expect(sampleAudit(statuses(5, 0, 0)).allowsRest).toBe(true);
  });
});
