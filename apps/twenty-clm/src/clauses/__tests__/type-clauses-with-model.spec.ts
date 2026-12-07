import { describe, expect, it } from 'vitest';

import {
  normaliseSubject,
  subjectFromHeading,
} from 'src/clauses/clause-subject.util';
import {
  batchPrompt,
  labelClausesWithModel,
  parseLabels,
  SYSTEM,
} from 'src/clauses/type-clauses-with-model.util';
import {
  chooseForModel,
  inheritedSubject,
} from 'src/clauses/type-version-clauses.util';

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

describe('subjects from headings', () => {
  it('turns a real heading into a subject and refuses party names and furniture', () => {
    expect(subjectFromHeading('NEGATIVE COVENANTS.')).toBe(
      'Negative covenants',
    );
    expect(
      subjectFromHeading('NO LIENS; REMOVAL; ABANDONMENT; QUIET ENJOYMENT'),
    ).toBe('No liens; removal; abandonment; quiet enjoyment');
    expect(subjectFromHeading('Remedies of Indemnitee')).toBe(
      'Remedies of Indemnitee',
    );
    expect(subjectFromHeading('PLUG POWER INC.,')).toBeNull();
    expect(subjectFromHeading('Exhibit A')).toBeNull();
    expect(subjectFromHeading('Signatures')).toBeNull();
    expect(normaliseSubject('  audit   rights: ')).toBe('Audit rights');
  });
});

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
    expect(result).toEqual([
      {
        id: 'a',
        subject: 'Insurance',
        summary: null,
        clauseType: 'INSURANCE',
        confidence: 0.9,
      },
    ]);
    expect(systems[0]).toBe(SYSTEM);
    expect(SYSTEM).toContain('"subject"');
    expect(SYSTEM).not.toContain('OTHER, "confidence"');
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

describe('transient failures', () => {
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
});

describe('choosing what the model sees', () => {
  const row = (
    id: string,
    clausePath: string,
    level: number,
    ordinal: number,
    heading: string | null,
    text: string,
  ) => ({
    id,
    clausePath,
    level,
    ordinal,
    heading,
    text,
    clauseType: 'OTHER',
    typeSource: 'RULES',
    subject: null,
  });
  it('prefers top-level and headed clauses, skips stubs, caps the rest by length, and lets sub-clauses inherit', () => {
    const rows = [
      row(
        't',
        '1',
        1,
        0,
        'Term',
        'This Agreement continues for five years from the Effective Date.',
      ),
      row('s1', '1.a', 2, 1, null, 'Short.'),
      row(
        's2',
        '1.b',
        2,
        2,
        null,
        'A longer sub-clause about renewal notices that must be given ninety days before expiry.',
      ),
      row(
        's3',
        '1.c',
        2,
        3,
        null,
        'Another sub-clause of middling length about something else entirely here.',
      ),
    ];
    expect(chooseForModel(rows, 2).map((r) => r.id)).toEqual(['t', 's2']);
    const subjects = new Map([['t', 'Term']]);
    expect(inheritedSubject(rows[3], subjects, rows)).toBe('Term');
    expect(inheritedSubject(rows[0], subjects, rows)).toBeNull();
  });
});
