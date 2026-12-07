import { describe, expect, it } from 'vitest';

import {
  normaliseSubject,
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
