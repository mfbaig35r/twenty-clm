import { describe, expect, it } from 'vitest';

import { batchPrompt, parseTypings, typeClausesWithModel } from 'src/clauses/type-clauses-with-model.util';

const clauses = [
  { id: 'a', clausePath: '7.b', heading: null, text: 'Lessee shall maintain commercial general liability insurance of not less than USD 5,000,000.' },
  { id: 'b', clausePath: '9', heading: null, text: 'Any dispute shall be finally settled by arbitration in London under the LCIA Rules.' },
  { id: 'c', clausePath: '12', heading: null, text: 'Lorem ipsum dolor sit amet.' },
];

describe('parseTypings', () => {
  it('keeps well-formed labels for known ids and known types only', () => {
    const reply = 'Here you go:\n[{"id":"a","type":"INSURANCE","confidence":0.92},{"id":"b","type":"DISPUTES","confidence":0.8},{"id":"zz","type":"TERM","confidence":0.9},{"id":"c","type":"MADE_UP","confidence":0.9},{"id":"a","type":"TERM","confidence":0.99}]';
    expect(parseTypings(reply, new Set(['a', 'b', 'c']))).toEqual([{ id: 'a', clauseType: 'INSURANCE', confidence: 0.92 }, { id: 'b', clauseType: 'DISPUTES', confidence: 0.8 }]);
    expect(parseTypings('no json here', new Set(['a']))).toEqual([]);
  });
});

describe('typeClausesWithModel', () => {
  it('sends ids, paths and excerpts, and keeps only confident, non-Other labels', async () => {
    const prompts: string[] = [];
    const complete = async (_system: string, user: string) => {
      prompts.push(user);
      return '[{"id":"a","type":"INSURANCE","confidence":0.9},{"id":"b","type":"DISPUTES","confidence":0.4},{"id":"c","type":"OTHER","confidence":0.95}]';
    };
    const result = await typeClausesWithModel(clauses, complete);
    expect(result).toEqual([{ id: 'a', clauseType: 'INSURANCE', confidence: 0.9 }]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('id: a');
    expect(prompts[0]).toContain('path: 9');
    expect(prompts[0]).toContain('LCIA Rules');
  });

  it('batches long lists', async () => {
    const many = Array.from({ length: 95 }, (_, i) => ({ id: `c${i}`, clausePath: String(i), heading: null, text: 'text' }));
    let calls = 0;
    await typeClausesWithModel(many, async () => { calls += 1; return '[]'; });
    expect(calls).toBe(3);
    expect(batchPrompt(many.slice(0, 2))).toContain('id: c1');
  });
});
