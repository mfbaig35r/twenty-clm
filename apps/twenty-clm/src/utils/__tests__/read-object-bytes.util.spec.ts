import { describe, expect, it } from 'vitest';

import { readObjectBytes } from 'src/utils/read-object-bytes.util';

describe('readObjectBytes', () => {
  it('returns the body as a Buffer', async () => {
    const bytes = await readObjectBytes(
      { Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) } },
      'versions/a.docx',
    );
    expect([...bytes]).toEqual([1, 2, 3]);
  });

  it('names the object when the body is missing instead of dereferencing nothing', async () => {
    await expect(readObjectBytes({}, 'versions/a.docx')).rejects.toThrow(
      'versions/a.docx has no body',
    );
  });
});
