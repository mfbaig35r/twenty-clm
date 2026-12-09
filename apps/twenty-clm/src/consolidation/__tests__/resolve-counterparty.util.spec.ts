import { describe, expect, it } from 'vitest';

import {
  type CounterpartyRecords,
  type CompanyRecord,
} from 'src/consolidation/find-candidates.util';
import { companyKey } from 'src/consolidation/name-key.util';
import { resolveCounterparty } from 'src/consolidation/resolve-counterparty.util';

const company = (
  id: string,
  name: string,
  contracts: number,
  aliases: string[] = [],
  domain: string | null = null,
): CompanyRecord => ({
  id,
  name,
  domain,
  createdAt: '2026-01-01',
  contracts: Array.from({ length: contracts }, (_, i) => ({
    id: `${id}-c${i}`,
    name: `Contract ${i} of ${name}`,
  })),
  aliases,
  key: companyKey(name),
});

const records = (companyRecords: CompanyRecord[]): CounterpartyRecords => ({
  companyRecords,
  personRecords: [],
  contractRows: [
    {
      id: 'x',
      name: 'Orphan',
      counterpartyId: null,
      counterpartyContactId: null,
    },
    {
      id: 'y',
      name: 'Owned',
      counterpartyId: 'ge1',
      counterpartyContactId: null,
    },
  ],
});

describe('resolveCounterparty', () => {
  it('is single only when one strong match has nothing it could be confused with', () => {
    const r = resolveCounterparty(
      records([
        company('w', 'Walmart Inc', 2),
        company('v', 'Vista Real Estate Development LLC', 1),
      ]),
      'Walmart, Inc.',
    );
    expect(r.resolution).toBe('single');
    expect(r.candidates.map((c) => [c.id, c.match.kind])).toEqual([
      ['w', 'same_key'],
    ]);
    expect(r.contractsWithoutCounterparty).toBe(1);
  });

  it('is ambiguous across a family and never picks a member', () => {
    const r = resolveCounterparty(
      records([
        company('ge1', 'GE Fuel Cell Systems, L.L.C.', 3),
        company('ge2', 'General Electric Company', 2, ['GE']),
        company('ge3', 'GE Capital Corporation', 1),
      ]),
      'GE',
    );
    expect(r.resolution).toBe('ambiguous');
    // The alias match outranks the two name-contains matches; within a kind, more contracts first.
    expect(r.candidates.map((c) => [c.id, c.match.kind])).toEqual([
      ['ge2', 'alias'],
      ['ge1', 'name_contains'],
      ['ge3', 'name_contains'],
    ]);
  });

  it('is ambiguous when the one match has a possible duplicate, and names it', () => {
    const r = resolveCounterparty(
      records([
        company('a', 'Emergent Power Inc', 2),
        company('b', 'Emergent Power, Inc.', 0),
      ]),
      'Emergent Power Inc',
    );
    expect(r.resolution).toBe('ambiguous');
    expect(r.candidates[0].possiblySameAs).toEqual([
      { id: 'b', name: 'Emergent Power, Inc.', contractsTotal: 0 },
    ]);
  });

  it('is none when nothing matches, and skips placeholders', () => {
    const r = resolveCounterparty(
      records([company('p', 'Lessor', 1), company('w', 'Walmart Inc', 1)]),
      'Lessor',
    );
    expect(r.resolution).toBe('none');
    expect(r.candidates).toEqual([]);
  });

  it('matches a domain only by its own label, and marks our own entity', () => {
    const r = resolveCounterparty(
      records([
        company('ge', 'General Electric', 1, [], 'https://www.ge.com'),
        company('dil', 'Diligent', 0, [], 'diligent.com'),
        company('us', 'DocuSign, Inc.', 0, [], 'docusign.com'),
      ]),
      'GE',
      10,
      ['DocuSign, Inc.', 'DocuSign'],
    );
    expect(r.candidates.map((c) => [c.id, c.match.kind])).toEqual([
      ['ge', 'domain'],
    ]);
    const us = resolveCounterparty(
      records([company('us', 'DocuSign', 0, [], 'docusign.com')]),
      'docusign',
      10,
      ['DocuSign, Inc.'],
    );
    expect(us.candidates[0].ourEntity).toBe(true);
  });

  it('finds people by name', () => {
    const r = resolveCounterparty(
      {
        companyRecords: [],
        personRecords: [
          {
            id: 'p1',
            name: 'Mark Sperry',
            domain: null,
            createdAt: '2026-01-01',
            contracts: [{ id: 'c', name: 'Severance' }],
            aliases: [],
            key: 'sperry|mark',
            companyId: null,
          },
        ],
        contractRows: [],
      },
      'mark sperry',
    );
    expect(r.resolution).toBe('single');
    expect(r.candidates[0]).toMatchObject({
      kind: 'person',
      match: { kind: 'exact_name' },
    });
  });
});
