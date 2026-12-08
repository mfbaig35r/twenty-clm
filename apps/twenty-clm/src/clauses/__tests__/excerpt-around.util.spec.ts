import { describe, expect, it } from 'vitest';

import { excerptAround } from 'src/clauses/excerpt-around.util';

const text =
  'Section 12. Assignment. Neither party may assign this Agreement without consent, except that either party may assign ' +
  'this Agreement in connection with a Change of Control of such party, provided that the assignee assumes all obligations ' +
  'hereunder and the other party is given written notice within thirty days of the Change of Control taking effect.';

describe('excerptAround', () => {
  it('returns the whole text when it fits', () => {
    expect(excerptAround('short clause', 'clause', 100)).toEqual({
      excerpt: 'short clause',
      matchedAt: 6,
    });
  });

  it('centres the window on the first match and marks the cuts', () => {
    const { excerpt, matchedAt } = excerptAround(
      text,
      'change of control',
      120,
    );
    expect(matchedAt).toBe(text.indexOf('Change of Control'));
    expect(excerpt.startsWith('...')).toBe(true);
    expect(excerpt.endsWith('...')).toBe(true);
    expect(excerpt).toContain('Change of Control');
    expect(excerpt.length).toBeLessThanOrEqual(126);
  });

  it('falls back to the opening when the needle is absent and collapses whitespace', () => {
    const { excerpt, matchedAt } = excerptAround(
      `A  clause\n\nwith   breaks ${'x '.repeat(100)}`,
      'absent',
      40,
    );
    expect(matchedAt).toBeNull();
    expect(excerpt.startsWith('A clause with breaks')).toBe(true);
    expect(excerpt.endsWith('...')).toBe(true);
  });
});
