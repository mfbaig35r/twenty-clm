import { describe, expect, it } from 'vitest';

import { normaliseText } from 'src/utils/normalise-text.util';

describe('normaliseText', () => {
  it('collapses whitespace, trims and lower-cases, and treats null as empty', () => {
    expect(normaliseText('  Wells   Fargo\n Equipment ')).toBe(
      'wells fargo equipment',
    );
    expect(normaliseText(null)).toBe('');
    expect(normaliseText(undefined)).toBe('');
  });

  it('keeps case on request', () => {
    expect(normaliseText(' Plug  Power Inc. ', { keepCase: true })).toBe(
      'Plug Power Inc.',
    );
  });
});
