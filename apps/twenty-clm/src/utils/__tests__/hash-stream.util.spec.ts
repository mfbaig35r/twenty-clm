import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';

import { hashStream } from 'src/utils/hash-stream.util';

describe('hashStream', () => {
  it('matches a one-shot digest and counts bytes across chunks', async () => {
    const parts = ['hello ', 'contract ', 'world'];
    const expected = createHash('sha256').update(parts.join('')).digest('hex');

    const result = await hashStream(
      Readable.from(parts.map((p) => Buffer.from(p))),
    );

    expect(result).toEqual({ sha256: expected, sizeBytes: 20 });
  });
});
