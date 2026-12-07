import { describe, expect, it } from 'vitest';

import {
  obligationsPrompt,
  parseObligations,
  proposeObligationsWithModel,
  wordOverlap,
} from 'src/clauses/propose-obligations-with-model.util';
import { OBLIGATIONS_PROMPT } from 'src/prompts/obligations.prompt';

const paths = new Set(['2', '7.b', '13']);

describe('parseObligations', () => {
  it('keeps well-formed obligations on known clauses, normalises kinds and recurrence, drops duplicates and strays', () => {
    const reply =
      '{"obligations":[{"clausePath":"[§7.b]","obligor":"Lessee","obligee":"Lessor","what":"Maintain USD 5,000,000 liability insurance.","kind":"OTHER","trigger":"at all times during the Term","dueDate":null,"recurrence":"NONE","reciprocal":false,"confidence":0.95},{"clausePath":"2","obligor":"Lessee","obligee":"Lessor","what":"Pay rent monthly in advance","kind":"PAYMENT","trigger":"on the first day of each month","dueDate":"not a date","recurrence":"MONTHLY","confidence":0.9},{"clausePath":"99","obligor":"X","what":"Do a thing","kind":"OTHER"},{"clausePath":"2","obligor":"Lessee","what":"pay rent monthly in advance","kind":"WEIRD"},{"clausePath":"13","obligor":"Both","obligee":"Each other","what":"Keep Confidential Information confidential","kind":"OTHER","reciprocal":true,"dueDate":"2027-01-31","confidence":0.8}]}';
    const out = parseObligations(reply, paths);
    expect(
      out.map((o) => [
        o.clausePath,
        o.what,
        o.kind,
        o.recurrence,
        o.dueDate,
        o.reciprocal,
      ]),
    ).toEqual([
      [
        '7.b',
        'Maintain USD 5,000,000 liability insurance',
        'OTHER',
        'NONE',
        null,
        false,
      ],
      ['2', 'Pay rent monthly in advance', 'PAYMENT', 'MONTHLY', null, false],
      [
        '13',
        'Keep Confidential Information confidential',
        'OTHER',
        'NONE',
        '2027-01-31',
        true,
      ],
    ]);
    expect(parseObligations('nothing', paths)).toEqual([]);
    // near-duplicates from one clause collapse to the first
    const near = parseObligations(
      '{"obligations":[{"clausePath":"2","obligor":"Lessee","what":"Pay Rent in U.S. dollar same-day funds","kind":"PAYMENT"},{"clausePath":"2","obligor":"Lessee","what":"Pay scheduled Rent monthly in advance in U.S. dollar same-day funds","kind":"PAYMENT"},{"clausePath":"2","obligor":"Lessee","what":"Keep the Equipment insured","kind":"OTHER"}]}',
      paths,
    );
    expect(near.map((o) => o.what)).toEqual([
      'Pay Rent in U.S. dollar same-day funds',
      'Keep the Equipment insured',
    ]);
    expect(
      wordOverlap(
        'Deliver annual financial statements',
        'Deliver GAAP unaudited quarterly financial statements',
      ),
    ).toBeGreaterThanOrEqual(0.6);
    expect(wordOverlap('Pay rent monthly', 'Maintain insurance')).toBe(0);
  });
});

describe('obligationsPrompt and proposeObligationsWithModel', () => {
  const clauses = [
    {
      clausePath: '0',
      heading: 'Recitals',
      subject: 'Recitals',
      summary: null,
      text: 'WHEREAS...',
      clauseType: 'RECITALS',
    },
    {
      clausePath: '2',
      heading: 'RENT',
      subject: 'Rent',
      summary: 'Lessee pays rent monthly in advance.',
      text: 'Lessee shall pay Rent monthly in advance on the first day of each month.',
      clauseType: 'PAYMENT',
    },
  ];
  it('leaves out recitals, definitions and signatures and asks with the obligations prompt', async () => {
    const prompt = obligationsPrompt(
      [{ name: 'Wells Fargo Equipment Finance, Inc.', role: 'lessor' }],
      clauses,
    );
    expect(prompt).toContain(
      'PARTIES: Wells Fargo Equipment Finance, Inc. (lessor)',
    );
    expect(prompt).toContain(
      '[§2] RENT (Rent) Lessee pays rent monthly in advance. | Lessee shall pay Rent',
    );
    expect(prompt).not.toContain('WHEREAS');
    let system = '';
    const out = await proposeObligationsWithModel([], clauses, async (s) => {
      system = s;
      return '{"obligations":[{"clausePath":"2","obligor":"Lessee","what":"Pay rent monthly in advance","kind":"PAYMENT","recurrence":"MONTHLY","confidence":0.9}]}';
    });
    expect(system).toBe(OBLIGATIONS_PROMPT.system);
    expect(out).toHaveLength(1);
    expect(await proposeObligationsWithModel([], [], async () => '{}')).toEqual(
      [],
    );
  });
});
