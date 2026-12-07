import { describe, expect, it } from 'vitest';

import { errorMessage } from 'src/utils/error-message.util';

describe('errorMessage', () => {
  it("reads an Error's message and turns anything else into text", () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage(42)).toBe('42');
    expect(errorMessage(undefined)).toBe('undefined');
  });
});
