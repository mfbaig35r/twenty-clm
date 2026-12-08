import { describe, expect, it } from 'vitest';

import { snakeKey, toSnakeKeys } from './envelope.ts';

describe('envelope keys', () => {
  it('turns camelCase keys into snake_case and leaves values alone', () => {
    expect(snakeKey('clauseId')).toBe('clause_id');
    expect(snakeKey('versionSha256')).toBe('version_sha256');
    expect(snakeKey('sha256')).toBe('sha256');
    expect(snakeKey('totalKind')).toBe('total_kind');
    expect(snakeKey('already_snake')).toBe('already_snake');
    expect(
      toSnakeKeys({
        clauseId: 'aB-9',
        nested: [{ charStart: 1, contract: { name: 'MixedCase Name' } }],
        text: 'Change Of Control stays',
      }),
    ).toEqual({
      clause_id: 'aB-9',
      nested: [{ char_start: 1, contract: { name: 'MixedCase Name' } }],
      text: 'Change Of Control stays',
    });
  });
});
