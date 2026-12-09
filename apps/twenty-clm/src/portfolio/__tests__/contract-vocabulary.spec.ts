import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  DOCUMENT_INTENTS,
  OBLIGATION_KINDS,
  OBLIGATION_STATUSES,
  pickKnown,
} from 'src/portfolio/contract-vocabulary';

const optionValues = (source: string, field: string): string[] => {
  const start = source.indexOf(`name: '${field}'`);
  const block = source.slice(start, source.indexOf('\n      ],', start));
  return [...block.matchAll(/value: '([A-Z_]+)'/g)].map((m) => m[1]);
};

describe('contract vocabulary', () => {
  const contract = readFileSync(
    new URL('../../objects/contract.ts', import.meta.url),
    'utf8',
  );
  const version = readFileSync(
    new URL('../../objects/document-version.ts', import.meta.url),
    'utf8',
  );

  const obligation = readFileSync(
    new URL('../../objects/obligation.ts', import.meta.url),
    'utf8',
  );

  it('matches the Obligation object definition', () => {
    expect([...OBLIGATION_KINDS]).toEqual(optionValues(obligation, 'kind'));
    expect([...OBLIGATION_STATUSES]).toEqual(
      optionValues(obligation, 'status'),
    );
  });

  it('matches the Contract object definition', () => {
    expect([...CONTRACT_TYPES]).toEqual(optionValues(contract, 'contractType'));
    expect([...CONTRACT_STATUSES]).toEqual(optionValues(contract, 'status'));
    expect([...DOCUMENT_INTENTS]).toEqual(
      optionValues(version, 'documentIntent'),
    );
  });

  it('separates known values from unknown ones', () => {
    expect(pickKnown(['NDA', 'nda', 'LEASE'], CONTRACT_TYPES)).toEqual({
      known: ['NDA', 'LEASE'],
      unknown: ['nda'],
    });
    expect(pickKnown(undefined, CONTRACT_TYPES)).toEqual({
      known: [],
      unknown: [],
    });
  });
});
