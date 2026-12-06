import { describe, expect, it } from 'vitest';

import { mayAutoAccept } from 'src/extraction/auto-accept-rule.util';

describe('mayAutoAccept', () => {
  it('fills empty verified fields, replaces Other with a confident type, and never touches a title', () => {
    expect(mayAutoAccept('governingLaw', '', 'VERIFIED', 0.95, 0.8)).toBe(true);
    expect(mayAutoAccept('governingLaw', 'Delaware', 'VERIFIED', 0.95, 0.8)).toBe(false);
    expect(mayAutoAccept('governingLaw', '', 'UNVERIFIED', 0.95, 0.8)).toBe(false);
    expect(mayAutoAccept('governingLaw', '', 'VERIFIED', 0.7, 0.8)).toBe(false);
    expect(mayAutoAccept('contractType', 'OTHER', 'NOT_CHECKED', 0.99, 0.8)).toBe(true);
    expect(mayAutoAccept('contractType', '', 'NOT_CHECKED', 0.9, 0.8)).toBe(true);
    expect(mayAutoAccept('contractType', 'OTHER', 'NOT_CHECKED', 0.85, 0.8)).toBe(false);
    expect(mayAutoAccept('contractType', 'LEASE', 'NOT_CHECKED', 0.99, 0.8)).toBe(false);
    expect(mayAutoAccept('name', '', 'VERIFIED', 0.99, 0.8)).toBe(false);
  });
});
