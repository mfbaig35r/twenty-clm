import { describe, expect, it } from 'vitest';

import {
  DIGEST_SYSTEM,
  digestPrompt,
  digestWithModel,
  keepCitedSentences,
  parseDigest,
} from 'src/clauses/digest-version-with-model.util';
import {
  counterpartyByElimination,
  parseOurEntities,
  verifyAgainstFacts,
} from 'src/clauses/verify-proposal.util';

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
    expect(DIGEST_SYSTEM).toContain('[§3]');
  });
  it('asks with the digest prompt and returns the parsed digest', async () => {
    let system = '';
    const d = await digestWithModel([], [], clauses, async (s) => {
      system = s;
      return '{"intent":"PRIMARY_CONTRACT","digest":"Lease [§0].","fields":{}}';
    });
    expect(system).toBe(DIGEST_SYSTEM);
    expect(d?.digest).toBe('Lease [§0].');
    expect(await digestWithModel([], [], [], async () => '{}')).toBeNull();
  });
});

describe('verifyAgainstFacts', () => {
  const facts = [
    {
      entityType: 'DATE',
      value: 'December 31, 2029',
      normalizedValue: '2029-12-31',
    },
    {
      entityType: 'DURATION',
      value: 'ninety (90) days',
      normalizedValue: '90 days',
    },
    {
      entityType: 'DURATION',
      value: 'three (3) months',
      normalizedValue: '3 months',
    },
    {
      entityType: 'AMOUNT',
      value: '$1,250,000',
      normalizedValue: 'USD 1250000',
    },
    {
      entityType: 'GOVERNING_LAW',
      value: 'New York',
      normalizedValue: 'New York',
    },
    {
      entityType: 'PARTY',
      value: 'Olin Corporation',
      normalizedValue: 'Olin Corporation',
    },
  ];
  it('verifies dates, durations, amounts, law and parties against the clause facts', () => {
    expect(verifyAgainstFacts('endDate', '2029-12-31', facts)).toBe('VERIFIED');
    expect(verifyAgainstFacts('endDate', '2030-01-01', facts)).toBe(
      'UNVERIFIED',
    );
    expect(verifyAgainstFacts('noticePeriodDays', '90', facts)).toBe(
      'VERIFIED',
    );
    expect(verifyAgainstFacts('noticePeriodDays', '90 days', facts)).toBe(
      'VERIFIED',
    );
    expect(verifyAgainstFacts('noticePeriodDays', '60', facts)).toBe(
      'UNVERIFIED',
    );
    expect(verifyAgainstFacts('value', 'USD 1250000', facts)).toBe('VERIFIED');
    expect(verifyAgainstFacts('governingLaw', 'State of New York', facts)).toBe(
      'VERIFIED',
    );
    expect(
      verifyAgainstFacts(
        'governingLaw',
        'New York',
        [],
        'Governing Law. This is a New York contract governed by New York law.',
      ),
    ).toBe('VERIFIED');
    expect(
      verifyAgainstFacts(
        'governingLaw',
        'Delaware',
        [],
        'Governing Law. New York law governs.',
      ),
    ).toBe('UNVERIFIED');
    expect(
      verifyAgainstFacts('counterpartyName', 'Olin Corporation', facts),
    ).toBe('VERIFIED');
    expect(verifyAgainstFacts('contractType', 'LEASE', facts)).toBe(
      'NOT_CHECKED',
    );
    expect(
      verifyAgainstFacts(
        'name',
        'Supply Agreement',
        [],
        'HYDROGEN SUPPLY AGREEMENT between...',
      ),
    ).toBe('VERIFIED');
  });
});

describe('counterpartyByElimination', () => {
  const ours = parseOurEntities(
    'Plug Power Inc. | Plug Power, LLC | Plug Power',
  );
  it('picks the signatory that is not us, and refuses when it cannot tell', () => {
    expect(
      counterpartyByElimination(
        [
          { name: 'Wells Fargo Equipment Finance, Inc.', aliases: ['Lessor'] },
          { name: 'Plug Power Inc.', aliases: ['Lessee'] },
        ],
        ours,
      ),
    ).toEqual({ name: 'Wells Fargo Equipment Finance, Inc.' });
    expect(
      counterpartyByElimination(
        [
          { name: 'PLUG POWER, L.L.C.', aliases: ['Plug Power', 'Company'] },
          { name: 'Gary Mittleman', aliases: ['you'] },
        ],
        ours,
      ),
    ).toEqual({ name: 'Gary Mittleman' });
    expect(
      counterpartyByElimination(
        [
          { name: 'Plug Power Inc.', aliases: [] },
          { name: 'Plug Power Limestone, LLC', aliases: ['Plug Power'] },
        ],
        ours,
      ),
    ).toBeNull();
    expect(
      counterpartyByElimination(
        [
          { name: 'Acme Ltd', aliases: [] },
          { name: 'Beta GmbH', aliases: [] },
        ],
        ours,
      ),
    ).toBeNull();
    expect(
      counterpartyByElimination([{ name: 'Acme Ltd', aliases: [] }], []),
    ).toBeNull();
  });
});

describe('pickCitedClause and sameValue', () => {
  it('picks the clause whose text holds the quote when paths repeat, and compares names loosely', async () => {
    const { pickCitedClause, sameValue } =
      await import('src/clauses/verify-proposal.util');
    const a = {
      id: 'a',
      text: 'Lessee’s CFO must provide a certificate.',
      factCount: 0,
    };
    const b = {
      id: 'b',
      text: 'END OF LEASE TERM OPTIONS Lessee must give 90 days’ notice before a Lease term ends.',
      factCount: 3,
    };
    expect(
      pickCitedClause(
        [a, b],
        'Lessee must give 90 days’ notice before a Lease term ends',
      )?.id,
    ).toBe('b');
    expect(pickCitedClause([a, b], 'no such words')?.id).toBe('b');
    expect(pickCitedClause([a], 'anything')?.id).toBe('a');
    expect(
      sameValue(
        'Wells Fargo Equipment Finance, Inc',
        'Wells Fargo Equipment Finance, Inc.',
      ),
    ).toBe(true);
    expect(sameValue('New York', 'Delaware')).toBe(false);
  });
});
