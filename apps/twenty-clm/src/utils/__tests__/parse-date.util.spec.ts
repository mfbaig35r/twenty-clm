import { describe, expect, it } from 'vitest';

import { parseDate } from 'src/utils/parse-date.util';

describe('parseDate', () => {
  it('handles the usual written forms', () => {
    expect(parseDate('1 January 2027')).toBe('2027-01-01');
    expect(parseDate('March 3rd, 2027')).toBe('2027-03-03');
    expect(parseDate('2027-12-31')).toBe('2027-12-31');
    expect(parseDate('soon')).toBeNull();
  });
});
