import { describe, expect, it } from 'vitest';

import {
  openingText,
  parseParties,
  resolvePartiesWithModel,
} from 'src/clauses/resolve-parties-with-model.util';
import { PARTIES_PROMPT } from 'src/prompts/parties.prompt';

describe('parseParties', () => {
  it('keeps one entry per party, tidies names and roles, and defaults signatories to true', () => {
    const reply =
      'Here:\n{"parties":[{"canonicalName":"PLUG POWER INC.","role":"The Lessee","surfaceForms":["Plug Power Inc.","Plug Power","Lessee","the Lessee"],"isCounterparty":true},{"canonicalName":"Wells Fargo Equipment Finance, Inc.","role":"lessor","surfaceForms":["Lessor"]},{"canonicalName":"Plug Power Inc.","role":"dup","surfaceForms":[]},{"canonicalName":"Delaware Secretary of State","role":"authority","surfaceForms":[],"isCounterparty":false}]}';
    const parties = parseParties(reply);
    expect(
      parties.map((p) => [p.canonicalName, p.role, p.isCounterparty]),
    ).toEqual([
      ['Plug Power Inc.', 'lessee', true],
      ['Wells Fargo Equipment Finance, Inc.', 'lessor', true],
      ['Delaware Secretary of State', 'authority', false],
    ]);
    expect(parties[0].surfaceForms).toContain('the Lessee');
    expect(parseParties('nothing')).toEqual([]);
  });
});

describe('openingText and resolvePartiesWithModel', () => {
  const clauses = [
    {
      ordinal: 0,
      clausePath: '0',
      clauseType: 'OTHER',
      text: 'MASTER LEASE AGREEMENT\nThis Master Lease Agreement is made between Wells Fargo Equipment Finance, Inc. ("Lessor") and Plug Power Inc. ("Lessee").',
    },
    {
      ordinal: 1,
      clausePath: '1',
      clauseType: 'TERM',
      text: 'The term is five years.',
    },
    {
      ordinal: 2,
      clausePath: '2',
      clauseType: 'RECITALS',
      text: 'WHEREAS the parties wish to lease equipment.',
    },
  ];
  it('shows the model the front matter and recitals first, then what follows until the budget is spent', () => {
    const opening = openingText(clauses);
    expect(opening.indexOf('Wells Fargo')).toBeLessThan(
      opening.indexOf('WHEREAS'),
    );
    expect(opening.indexOf('WHEREAS')).toBeLessThan(
      opening.indexOf('five years'),
    );
    const legendFirst = [
      {
        ordinal: 0,
        clausePath: '0',
        clauseType: 'OTHER',
        text: 'THIS SECURITY HAS NOT BEEN REGISTERED UNDER THE SECURITIES ACT OF 1933.',
      },
      {
        ordinal: 1,
        clausePath: '1',
        clauseType: 'OTHER',
        text: 'WARRANT issued by Plug Power, LLC (the "Company") to Michael J. Cudahy (the "Holder").',
      },
    ];
    expect(openingText(legendFirst)).toContain('Cudahy');
    expect(openingText(clauses, 60)).toHaveLength(60);
    const withSignatures = [
      ...clauses,
      {
        ordinal: 9,
        clausePath: '9',
        clauseType: 'SIGNATURES',
        text: 'IN WITNESS WHEREOF: PLUG POWER ENERGY LOAN BORROWER LLC, By: /s/ Paul Middleton. CITIBANK, N.A., By: /s/ O. Smith',
      },
    ];
    const text = openingText(withSignatures, 6000);
    expect(text).toContain('[signature block]');
    expect(text.indexOf('[signature block]')).toBeGreaterThan(
      text.indexOf('five years'),
    );
  });
  it('asks with the parties prompt and skips openings too short to hold a party', async () => {
    const systems: string[] = [];
    const complete = async (system: string) => {
      systems.push(system);
      return '{"parties":[{"canonicalName":"Plug Power Inc.","role":"lessee","surfaceForms":["Lessee"],"isCounterparty":true}]}';
    };
    expect(
      (await resolvePartiesWithModel(openingText(clauses), complete)).map(
        (p) => p.canonicalName,
      ),
    ).toEqual(['Plug Power Inc.']);
    expect(systems[0]).toBe(PARTIES_PROMPT.system);
    expect(await resolvePartiesWithModel('Too short.', complete)).toEqual([]);
  });
});
