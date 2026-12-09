import { describe, expect, it } from 'vitest';

import {
  canonicalSubject,
  normaliseSubject,
  phraseVariants,
  subjectFromHeading,
} from 'src/clauses/clause-subject.util';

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

describe('one concept, several spellings', () => {
  it('folds stored subjects to one spelling and keeps the capital', () => {
    expect(normaliseSubject('Change in Control Acceleration')).toBe(
      'Change of control Acceleration',
    );
    expect(canonicalSubject('Vesting; change-in-control')).toBe(
      'Vesting; change of control',
    );
    expect(canonicalSubject('Export control laws')).toBe('Export control laws');
  });

  it('expands a search phrase to every spelling, and leaves other phrases alone', () => {
    expect(phraseVariants('change in control period').sort()).toEqual(
      [
        'change in control period',
        'change of control period',
        'change-in-control period',
        'change-of-control period',
      ].sort(),
    );
    expect(phraseVariants('indemnification')).toEqual(['indemnification']);
  });
});
