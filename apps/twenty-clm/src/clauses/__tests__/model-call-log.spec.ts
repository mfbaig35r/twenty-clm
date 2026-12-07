import { describe, expect, it } from 'vitest';

import {
  type ChosenModel,
  type ModelCallRecord,
  usageBox,
  withModelLog,
} from 'src/clauses/model-call-log.util';

const chosen = (
  reply: () => Promise<string>,
  usage = usageBox(),
): ChosenModel => ({
  complete: async () => {
    const r = await reply();
    usage.set({ inputTokens: 1000, outputTokens: 50 });
    return r;
  },
  model: 'm',
  provider: 'openai',
  lastUsage: usage.get,
});

describe('withModelLog', () => {
  it('records latency, sizes and tokens for a call that succeeds', async () => {
    const records: ModelCallRecord[] = [];
    const logged = withModelLog(
      chosen(async () => 'reply'),
      { purpose: 'digest', contractId: 'c1', documentVersionId: 'v1' },
      async (r) => {
        records.push(r);
      },
    );
    expect(await logged.complete('sys', 'user')).toBe('reply');
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      purpose: 'digest',
      provider: 'openai',
      model: 'm',
      ok: true,
      promptChars: 7,
      replyChars: 5,
      inputTokens: 1000,
      outputTokens: 50,
    });
    expect(records[0].ms).toBeGreaterThanOrEqual(0);
  });

  it('records the failure and rethrows the error', async () => {
    const records: ModelCallRecord[] = [];
    const logged = withModelLog(
      chosen(async () => {
        throw new Error('OpenAI API 503: busy');
      }),
      { purpose: 'labels', contractId: null, documentVersionId: 'v1' },
      async (r) => {
        records.push(r);
      },
    );
    await expect(logged.complete('s', 'u')).rejects.toThrow('503');
    expect(records[0]).toMatchObject({
      ok: false,
      error: 'OpenAI API 503: busy',
      replyChars: 0,
      inputTokens: null,
    });
  });

  it('never lets a failed event write break the completion', async () => {
    const logged = withModelLog(
      chosen(async () => 'fine'),
      { purpose: 'parties', contractId: 'c', documentVersionId: 'v' },
      async () => {
        throw new Error('chain busy');
      },
    );
    expect(await logged.complete('s', 'u')).toBe('fine');
  });
});
