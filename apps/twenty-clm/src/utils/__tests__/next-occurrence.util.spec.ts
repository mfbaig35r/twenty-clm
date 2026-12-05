import { describe, expect, it } from 'vitest';

import { nextOccurrence } from 'src/utils/next-occurrence.util';

describe('nextOccurrence', () => {
  it('advances by calendar months', () => {
    expect(nextOccurrence('2026-12-05', 'MONTHLY')).toBe('2027-01-05');
    expect(nextOccurrence('2026-12-05', 'QUARTERLY')).toBe('2027-03-05');
    expect(nextOccurrence('2026-12-05', 'ANNUALLY')).toBe('2027-12-05');
  });

  it('clamps to the end of a shorter month', () => {
    expect(nextOccurrence('2027-01-31', 'MONTHLY')).toBe('2027-02-28');
    expect(nextOccurrence('2028-02-29', 'ANNUALLY')).toBe('2029-02-28');
    expect(nextOccurrence('2026-11-30', 'QUARTERLY')).toBe('2027-02-28');
  });

  it('has no next occurrence for a one-off', () => {
    expect(nextOccurrence('2026-12-05', 'NONE')).toBeNull();
  });
});
