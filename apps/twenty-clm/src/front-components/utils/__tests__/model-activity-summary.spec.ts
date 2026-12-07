import { describe, expect, it } from 'vitest';

import { summarise } from 'src/logic-functions/model-activity-summary.logic-function';

describe('model activity summary', () => {
  it('counts calls and failures, takes percentiles and sums tokens per purpose', () => {
    const s = summarise([
      {
        purpose: 'labels',
        ms: 1000,
        ok: true,
        inputTokens: 10,
        outputTokens: 1,
      },
      {
        purpose: 'labels',
        ms: 3000,
        ok: true,
        inputTokens: 10,
        outputTokens: 1,
      },
      {
        purpose: 'digest',
        ms: 9000,
        ok: false,
        inputTokens: null,
        outputTokens: null,
      },
    ]);
    expect(s.calls).toBe(3);
    expect(s.failed).toBe(1);
    expect(s.p50).toBe(3000);
    expect(s.inputTokens).toBe(20);
    expect(s.byPurpose[0]).toMatchObject({
      purpose: 'labels',
      calls: 2,
      p50: 3000,
      failed: 0,
    });
  });
  it('is empty-safe', () => {
    expect(summarise([])).toMatchObject({
      calls: 0,
      p50: 0,
      p95: 0,
      byPurpose: [],
    });
  });
});
