import { Response } from 'twenty-sdk/logic-function';
import { describe, expect, it } from 'vitest';

import { ModelConfigurationError } from 'src/model/model-configuration-error';
import { type ModelPassResult } from 'src/types/model-pass-result';
import { respondToModelPass } from 'src/utils/model-pass-response.util';

const status = async (
  result: ModelPassResult<{ n: number }> | Error,
): Promise<number | 'done'> => {
  const out = await respondToModelPass(
    async () => {
      if (result instanceof Error) throw result;
      return result;
    },
    { off: 'turn the model on' },
  );
  return out instanceof Response ? (out.status ?? 0) : out.status;
};

describe('respondToModelPass', () => {
  it('hands a finished pass back as it is', async () => {
    const out = await respondToModelPass(
      async () => ({ status: 'done' as const, n: 3 }),
      { off: 'x' },
    );
    expect(out).toEqual({ status: 'done', n: 3 });
  });

  it('maps the other outcomes to 409 and 404', async () => {
    expect(await status({ status: 'off' })).toBe(409);
    expect(await status({ status: 'not-found' })).toBe(404);
    expect(await status({ status: 'no-clauses' })).toBe(409);
    expect(await status({ status: 'not-latest' })).toBe(409);
    const off = await respondToModelPass(
      async () => ({ status: 'off' as const }),
      { off: 'turn the model on' },
    );
    expect(off instanceof Response && JSON.parse(String(off.body))).toEqual({
      error: 'turn the model on',
    });
  });

  it('answers 502 for a provider error and 409 for a missing key, and rethrows the rest', async () => {
    expect(await status(new Error('OpenAI API 503: busy'))).toBe(502);
    expect(await status(new ModelConfigurationError('openai'))).toBe(409);
    await expect(status(new Error('ECONNRESET'))).rejects.toThrow('ECONNRESET');
  });
});
