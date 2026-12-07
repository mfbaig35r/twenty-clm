import { describe, expect, it } from 'vitest';

import {
  batchPrompt,
  labelClausesWithModel,
  parseLabels,
} from 'src/clauses/type-clauses-with-model.util';
import { LABELS_PROMPT } from 'src/prompts/labels.prompt';

const clauses = [
  {
    id: 'a',
    clausePath: '7.b',
    heading: null,
    text: 'Lessee shall maintain commercial general liability insurance of not less than USD 5,000,000.',
  },
  {
    id: 'b',
    clausePath: '9',
    heading: 'NEGATIVE COVENANTS',
    text: 'The Borrower shall not, without consent, incur indebtedness or grant liens.',
  },
  {
    id: 'c',
    clausePath: '12',
    heading: null,
    text: 'Lorem ipsum dolor sit amet.',
  },
];

describe('parseLabels', () => {
  it('keeps subject and type for known ids, defaults a bad type to OTHER, and ignores unknown ids', () => {
    const reply =
      'Sure:\n[{"id":"a","subject":"insurance requirements.","summary":"short","type":"INSURANCE","confidence":0.92},{"id":"b","subject":"Negative covenants","type":"MADE_UP","confidence":0.9},{"id":"zz","subject":"x","type":"TERM","confidence":0.9},{"id":"a","subject":"dup","type":"TERM","confidence":0.99}]';
    expect(parseLabels(reply, new Set(['a', 'b', 'c']))).toEqual([
      {
        id: 'a',
        subject: 'Insurance requirements',
        summary: null,
        clauseType: 'INSURANCE',
        confidence: 0.92,
      },
      {
        id: 'b',
        subject: 'Negative covenants',
        summary: null,
        clauseType: 'OTHER',
        confidence: 0.9,
      },
    ]);
    expect(parseLabels('no json', new Set(['a']))).toEqual([]);
  });
});

describe('labelClausesWithModel', () => {
  it('sends ids, paths, headings and excerpts with the subject-and-type prompt, in batches', async () => {
    const prompts: string[] = [];
    const systems: string[] = [];
    const complete = async (system: string, user: string) => {
      systems.push(system);
      prompts.push(user);
      return '[{"id":"a","subject":"Insurance","type":"INSURANCE","confidence":0.9}]';
    };
    const result = await labelClausesWithModel(clauses, complete);
    expect(result.failure).toBeNull();
    expect(result.labels).toEqual([
      {
        id: 'a',
        subject: 'Insurance',
        summary: null,
        clauseType: 'INSURANCE',
        confidence: 0.9,
      },
    ]);
    expect(systems[0]).toBe(LABELS_PROMPT.system);
    expect(LABELS_PROMPT.system).toContain('"subject"');
    expect(LABELS_PROMPT.system).not.toContain('OTHER, "confidence"');
    expect(prompts[0]).toContain('heading: NEGATIVE COVENANTS');
    expect(prompts[0]).toContain('path: 7.b');
    const many = Array.from({ length: 95 }, (_, i) => ({
      id: `c${i}`,
      clausePath: String(i),
      heading: null,
      text: 'text',
    }));
    let calls = 0;
    await labelClausesWithModel(many, async () => {
      calls += 1;
      return '[]';
    });
    expect(calls).toBe(5);
    expect(batchPrompt(many.slice(0, 2))).toContain('id: c1');
  });
});

describe('failures', () => {
  it('splits a batch in two and retries when the model call times out, and gives up on a real error', async () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      id: `c${i}`,
      clausePath: String(i),
      heading: null,
      text: 'text',
    }));
    let calls = 0;
    const flaky = async (_s: string, user: string) => {
      calls += 1;
      if ((user.match(/^id: /gm) ?? []).length > 10)
        throw new Error('fetch failed');
      return '[]';
    };
    await labelClausesWithModel(many, flaky);
    expect(calls).toBe(3);
    await expect(
      labelClausesWithModel(many, async () => {
        throw new Error('OpenAI API 401: bad key');
      }),
    ).rejects.toThrow('401');
  });

  it('keeps the labels of the batches that succeeded when a later batch fails for good', async () => {
    const many = Array.from({ length: 45 }, (_, i) => ({
      id: `c${i}`,
      clausePath: String(i),
      heading: null,
      text: 'text',
    }));
    let calls = 0;
    const run = await labelClausesWithModel(many, async (_s, user) => {
      calls += 1;
      if (calls === 3) throw new Error('OpenAI API 400: too long');
      const first = user.match(/^id: (\S+)/m)?.[1] ?? '';
      return `[{"id":"${first}","subject":"Subject","type":"TERM","confidence":0.9}]`;
    });
    expect(calls).toBe(3);
    expect(run.labels.map((l) => l.id)).toEqual(['c0', 'c20']);
    expect(run.failure).toBe('OpenAI API 400: too long');
  });
});
