import { describe, expect, it } from 'vitest';

import {
  chooseForModel,
  inheritedSubject,
} from 'src/clauses/type-version-clauses.service';

describe('choosing what the model sees', () => {
  const row = (
    id: string,
    clausePath: string,
    level: number,
    ordinal: number,
    heading: string | null,
    text: string,
  ) => ({
    id,
    clausePath,
    level,
    ordinal,
    heading,
    text,
    clauseType: 'OTHER',
    typeSource: 'RULES',
    subject: null,
  });
  it('prefers top-level and headed clauses, skips stubs, caps the rest by length, and lets sub-clauses inherit', () => {
    const rows = [
      row(
        't',
        '1',
        1,
        0,
        'Term',
        'This Agreement continues for five years from the Effective Date.',
      ),
      row('s1', '1.a', 2, 1, null, 'Short.'),
      row(
        's2',
        '1.b',
        2,
        2,
        null,
        'A longer sub-clause about renewal notices that must be given ninety days before expiry.',
      ),
      row(
        's3',
        '1.c',
        2,
        3,
        null,
        'Another sub-clause of middling length about something else entirely here.',
      ),
    ];
    expect(chooseForModel(rows, 2).map((r) => r.id)).toEqual(['t', 's2']);
    const subjects = new Map([['t', 'Term']]);
    expect(inheritedSubject(rows[3], subjects, rows)).toBe('Term');
    expect(inheritedSubject(rows[0], subjects, rows)).toBeNull();
  });
});
