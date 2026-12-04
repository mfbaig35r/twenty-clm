import { describe, expect, it } from 'vitest';

import { daysUntil } from 'src/utils/days-until.util';

describe('daysUntil', () => {
  it('counts forward, backward and across a month boundary', () => {
    expect(daysUntil('2026-12-04', '2026-12-04')).toBe(0);
    expect(daysUntil('2026-12-04', '2027-01-03')).toBe(30);
    expect(daysUntil('2026-12-04', '2026-11-30')).toBe(-4);
  });
});
