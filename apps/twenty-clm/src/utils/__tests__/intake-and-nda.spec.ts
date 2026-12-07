import { describe, expect, it } from 'vitest';

import {
  cleanSubject,
  guessContractType,
} from 'src/utils/guess-contract-type.util';
import { ndaSelfServiceEligibility } from 'src/utils/nda-self-service-eligibility.util';

describe('guessContractType and cleanSubject', () => {
  it('reads the obvious words and falls back to Other', () => {
    expect(guessContractType('Re: NDA for the Initech pilot')).toBe('NDA');
    expect(guessContractType('Master services agreement with Hooli')).toBe(
      'MSA',
    );
    expect(guessContractType('Office lease renewal')).toBe('LEASE');
    expect(guessContractType('Can we sign something?')).toBe('OTHER');
    expect(cleanSubject('Fwd: Re: NDA for the Initech pilot')).toBe(
      'NDA for the Initech pilot',
    );
    expect(cleanSubject('   ')).toBe('Contract request by email');
  });
});

describe('ndaSelfServiceEligibility', () => {
  const base = {
    contractType: 'NDA',
    status: 'REQUESTED',
    valueMajor: null,
    hasActiveTemplate: true,
    maxValueMajor: 25_000,
  };
  it('passes a fresh NDA under the cap with a template', () => {
    expect(ndaSelfServiceEligibility(base)).toEqual({ eligible: true });
    expect(ndaSelfServiceEligibility({ ...base, valueMajor: 25_000 })).toEqual({
      eligible: true,
    });
  });
  it('explains every refusal', () => {
    expect(
      ndaSelfServiceEligibility({ ...base, contractType: 'MSA' }),
    ).toMatchObject({
      eligible: false,
      reason: expect.stringContaining('not an NDA'),
    });
    expect(
      ndaSelfServiceEligibility({ ...base, status: 'DRAFT' }),
    ).toMatchObject({
      eligible: false,
      reason: expect.stringContaining('DRAFT'),
    });
    expect(
      ndaSelfServiceEligibility({ ...base, valueMajor: 30_000 }),
    ).toMatchObject({
      eligible: false,
      reason: expect.stringContaining('cap'),
    });
    expect(
      ndaSelfServiceEligibility({ ...base, hasActiveTemplate: false }),
    ).toMatchObject({ eligible: false, reason: 'no active NDA template' });
  });
});
