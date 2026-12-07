import { describe, expect, it } from 'vitest';

import {
  digestPrompt,
  digestWithModel,
  keepCitedSentences,
  parseDigest,
} from 'src/clauses/digest-version-with-model.util';
import { DIGEST_PROMPT } from 'src/prompts/digest.prompt';

const paths = new Set(['0', '1', '2', '2.1', '7', '14.3']);

describe('keepCitedSentences', () => {
  it('keeps sentences that cite existing clauses and drops the rest, counting them', () => {
    const r = keepCitedSentences(
      'Wells Fargo leases equipment to Plug Power [§0]. The term is 78 months [§2, §2.1]. It is a fair deal. New York law governs [§99].',
      paths,
    );
    expect(r.text).toBe(
      'Wells Fargo leases equipment to Plug Power [§0]. The term is 78 months [§2, §2.1].',
    );
    expect(r.dropped).toBe(2);
    // Citations written after the full stop stay with the sentence they follow.
    const after = keepCitedSentences(
      'Wells Fargo leases equipment to Plug Power. [§0] The term is 78 months. [§2, §2.1] Fair deal.',
      paths,
    );
    expect(after.text).toBe(
      'Wells Fargo leases equipment to Plug Power. [§0] The term is 78 months. [§2, §2.1]',
    );
    expect(after.dropped).toBe(1);
    const abbreviations = keepCitedSentences(
      'Stream U.S. Data Centers, LLC is the purchaser and Plug Power Inc. is the seller [§0]. Closing is on No. 3 Main St. on 1 June [§7].',
      paths,
    );
    expect(abbreviations.dropped).toBe(0);
    expect(abbreviations.text).toContain(
      'Stream U.S. Data Centers, LLC is the purchaser and Plug Power Inc. is the seller [§0].',
    );
  });
});

describe('parseDigest', () => {
  it('reads intent, digest and field proposals, ignoring unknown fields and empty values', () => {
    const reply =
      'Here:\n{"intent":"PRIMARY_CONTRACT","digest":"A lease between A and B [§0]. Term of five years [§2].","fields":{"endDate":{"value":"2029-12-31","clausePath":"§2","quote":"until December 31, 2029","confidence":0.9},"governingLaw":{"value":"New York","clausePath":"14.3","quote":"laws of the State of New York","confidence":0.95},"colour":{"value":"blue"},"value":{"value":"","clausePath":"7"}}}';
    const d = parseDigest(reply, paths)!;
    expect(d.intent).toBe('PRIMARY_CONTRACT');
    expect(d.digest).toContain('Term of five years [§2].');
    expect(d.fields.map((f) => [f.field, f.value, f.clausePath])).toEqual([
      ['endDate', '2029-12-31', '2'],
      ['governingLaw', 'New York', '14.3'],
    ]);
    const bracketed = parseDigest(
      '{"intent":"PRIMARY_CONTRACT","digest":"","fields":{"value":{"value":"USD 3000000","clausePath":"[§0.18, §5]","quote":"up to $3,000,000"},"noticePeriodDays":{"value":"30","clausePath":"§21.a","quote":"30 days"}}}',
      paths,
    )!;
    expect(bracketed.fields.map((f) => f.clausePath)).toEqual(['0.18', '21.a']);
    expect(parseDigest('nope', paths)).toBeNull();
    expect(
      parseDigest('{"intent":"WHATEVER","digest":"","fields":{}}', paths)
        ?.intent,
    ).toBe('OTHER');
  });
});

describe('digestPrompt and digestWithModel', () => {
  const clauses = [
    {
      clausePath: '0',
      heading: 'MASTER LEASE AGREEMENT',
      subject: 'Parties',
      summary: 'Wells Fargo leases equipment to Plug Power.',
      text: '...',
      clauseType: 'PARTIES',
      facts: ['party Wells Fargo Equipment Finance, Inc.', 'date 2019-04-10'],
    },
    {
      clausePath: '2',
      heading: 'TERM AND RENT',
      subject: 'Lease term and rent',
      summary: null,
      text: 'The initial term for each Lease shall be 78 months.',
      clauseType: 'TERM',
      facts: ['duration 78 months'],
    },
  ];
  it('puts parties, our side and the clauses with summaries and facts in the prompt', () => {
    const prompt = digestPrompt(
      [
        {
          name: 'Wells Fargo Equipment Finance, Inc.',
          role: 'lessor',
          aliases: ['Lessor'],
        },
      ],
      ['Plug Power Inc.'],
      clauses,
    );
    expect(prompt).toContain(
      'PARTIES: Wells Fargo Equipment Finance, Inc. (lessor), also "Lessor"',
    );
    expect(prompt).toContain('OUR_ENTITIES: Plug Power Inc.');
    expect(prompt).toContain(
      '[§0] MASTER LEASE AGREEMENT (Parties) {PARTIES} Wells Fargo leases equipment to Plug Power. | facts: party Wells Fargo Equipment Finance, Inc.; date 2019-04-10',
    );
    expect(prompt).toContain(
      '[§2] TERM AND RENT (Lease term and rent) {TERM} The initial term for each Lease shall be 78 months. | facts: duration 78 months',
    );
    expect(DIGEST_PROMPT.system).toContain('[§3]');
  });
  it('asks with the digest prompt and returns the parsed digest', async () => {
    let system = '';
    const d = await digestWithModel([], [], clauses, async (s) => {
      system = s;
      return '{"intent":"PRIMARY_CONTRACT","digest":"Lease [§0].","fields":{}}';
    });
    expect(system).toBe(DIGEST_PROMPT.system);
    expect(d?.digest).toBe('Lease [§0].');
    expect(await digestWithModel([], [], [], async () => '{}')).toBeNull();
  });
});
