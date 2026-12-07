import { describe, expect, it } from 'vitest';

import { formatDate } from 'src/front-components/utils/format-date.util';
import { formatDateTime } from 'src/front-components/utils/format-date-time.util';

describe('formatDate', () => {
  it('reads a bare date as UTC so the day never shifts', () => {
    expect(formatDate('2026-12-07', 'en')).toBe('Dec 7, 2026');
    expect(formatDate('2026-12-07', 'en-GB')).toBe('7 Dec 2026');
  });

  it('keeps the day of a timestamp and tolerates missing or odd input', () => {
    expect(formatDate('2026-12-07T12:00:00.000Z', 'en-GB')).toBe('7 Dec 2026');
    expect(formatDate(null, 'en')).toBe('');
    expect(formatDate('', 'en')).toBe('');
    expect(formatDate('not a date', 'en')).toBe('not a date');
  });
});

describe('formatDateTime', () => {
  it('shows the day and the time, and tolerates missing input', () => {
    const shown = formatDateTime('2026-12-07T12:34:00.000Z', 'en-GB');
    expect(shown).toContain('2026');
    expect(shown).toMatch(/\d{2}:\d{2}/);
    expect(formatDateTime(undefined, 'en')).toBe('');
  });
});
