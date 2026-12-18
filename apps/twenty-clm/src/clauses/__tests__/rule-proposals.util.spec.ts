import { describe, expect, it } from 'vitest';

import { ruleProposals } from 'src/clauses/rule-proposals.util';

const clauses = [
  {
    id: 'c0',
    ordinal: 0,
    text: 'MASTER SERVICES AGREEMENT This Agreement is entered into as of March 1, 2024 by and between Northwind Analytics, Inc. and Harbor Freight Logistics LLC.',
  },
  {
    id: 'c9',
    ordinal: 9,
    text: 'Notices given on June 5, 2025 are effective. This Agreement is governed by the laws of the State of New York.',
  },
];
const facts = [
  {
    documentClauseId: 'c0',
    entityType: 'DATE',
    value: 'March 1, 2024',
    normalizedValue: '2024-03-01',
    entityRole: null,
    otherNames: [],
  },
  {
    documentClauseId: 'c0',
    entityType: 'PARTY',
    value: 'Northwind Analytics, Inc.',
    normalizedValue: 'Northwind Analytics, Inc.',
    entityRole: 'Supplier',
    otherNames: ['Supplier'],
  },
  {
    documentClauseId: 'c0',
    entityType: 'PARTY',
    value: 'Harbor Freight Logistics LLC',
    normalizedValue: 'Harbor Freight Logistics LLC',
    entityRole: 'Customer',
    otherNames: ['Customer'],
  },
  {
    documentClauseId: 'c9',
    entityType: 'DATE',
    value: 'June 5, 2025',
    normalizedValue: '2025-06-05',
    entityRole: null,
    otherNames: [],
  },
  {
    documentClauseId: 'c9',
    entityType: 'GOVERNING_LAW',
    value: 'State of New York',
    normalizedValue: 'New York',
    entityRole: null,
    otherNames: [],
  },
];

describe('ruleProposals', () => {
  it('proposes the dating date, the governing law and the party that is not us', () => {
    const proposals = ruleProposals({
      clauses,
      facts,
      ourEntities: ['harbor freight logistics'],
      filled: new Set(),
    });
    expect(proposals.map((p) => [p.field, p.value])).toEqual([
      ['effectiveDate', '2024-03-01'],
      ['governingLaw', 'New York'],
      ['counterpartyName', 'Northwind Analytics, Inc.'],
    ]);
    expect(proposals[0]?.quote).toContain('entered into as of March 1, 2024');
  });

  it('leaves filled fields alone and proposes no counterparty when we are not named', () => {
    const proposals = ruleProposals({
      clauses,
      facts,
      ourEntities: [],
      filled: new Set(['effectiveDate']),
    });
    expect(proposals.map((p) => p.field)).toEqual(['governingLaw']);
  });

  it('does not take the date of another agreement the opening names', () => {
    const recital = [
      {
        id: 'r0',
        ordinal: 0,
        text: 'LICENSE AGREEMENT Paris, France; WHEREAS, pursuant to a Master and Shareholders Agreement dated January 24, 2012 the parties agreed.',
      },
    ];
    const recitalFacts = [
      {
        documentClauseId: 'r0',
        entityType: 'DATE',
        value: 'January 24, 2012',
        normalizedValue: '2012-01-24',
        entityRole: null,
        otherNames: [],
      },
    ];
    expect(
      ruleProposals({
        clauses: recital,
        facts: recitalFacts,
        ourEntities: [],
        filled: new Set(),
      }),
    ).toEqual([]);
  });
});
