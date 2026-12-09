import { describe, expect, it } from 'vitest';

import {
  counterpartyByElimination,
  parseOurEntities,
  pickCitedClause,
  sameValue,
  verifyAgainstFacts,
} from 'src/clauses/verify-proposal.util';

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
  it('prefers the principal over a representative, an agent or a parent that joins for one section', () => {
    const docusign = parseOurEntities(
      'DocuSign, Inc.|DocuSign International, Inc.|DocuSign',
    );
    expect(
      counterpartyByElimination(
        [
          {
            name: 'Fortis Advisors LLC',
            aliases: [],
            role: "shareholders' representative",
          },
          { name: 'DocuSign, Inc.', aliases: [], role: 'parent' },
          {
            name: 'DocuSign International, Inc.',
            aliases: [],
            role: 'purchaser',
          },
          { name: 'Seal Software Group Limited', aliases: [], role: 'company' },
        ],
        docusign,
      ),
    ).toEqual({ name: 'Seal Software Group Limited' });
    expect(
      counterpartyByElimination(
        [
          {
            name: 'Silicon Valley Bank',
            aliases: [],
            role: 'administrative agent',
          },
          { name: 'DocuSign, Inc.', aliases: [], role: 'borrower' },
        ],
        docusign,
      ),
    ).toEqual({ name: 'Silicon Valley Bank' });
  });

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
  it('picks the clause whose text holds the quote when paths repeat, and compares names loosely', () => {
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

describe('parseOurEntities', () => {
  it('normalises for matching by default and keeps the names as written on request', () => {
    const setting = ' Plug Power Inc. | PLUG POWER, LLC |x| ';
    expect(parseOurEntities(setting)).toEqual([
      'plug power inc.',
      'plug power, llc',
    ]);
    expect(parseOurEntities(setting, { keepCase: true })).toEqual([
      'Plug Power Inc.',
      'PLUG POWER, LLC',
    ]);
    expect(parseOurEntities(undefined)).toEqual([]);
  });
});
