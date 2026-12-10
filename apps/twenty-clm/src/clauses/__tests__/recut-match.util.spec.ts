import { describe, expect, it } from 'vitest';

import {
  carryOver,
  matchClauses,
  type OldClause,
} from 'src/clauses/recut-match.util';
import { type SegmentedClause } from 'src/clauses/segment-docx.util';

const fresh = (
  ordinal: number,
  clausePath: string,
  charStart: number,
  charEnd: number,
  sha256: string,
): SegmentedClause => ({
  ordinal,
  level: clausePath.split('.').length,
  clausePath,
  number: null,
  heading: null,
  text: 'x'.repeat(charEnd - charStart),
  charStart,
  charEnd,
  sha256,
  clauseType: 'OTHER',
});
const old = (
  id: string,
  clausePath: string,
  charStart: number,
  charEnd: number,
  sha256: string,
  extra: Partial<OldClause> = {},
): OldClause => ({
  id,
  ordinal: 0,
  clausePath,
  charStart,
  charEnd,
  sha256,
  clauseType: 'OTHER',
  typeSource: 'RULES',
  subject: '',
  subjectSource: 'HEADING',
  ...extra,
});

describe('matchClauses', () => {
  const next = [
    fresh(0, '0', 0, 100, 'A'),
    fresh(1, '1', 100, 400, 'B'),
    fresh(2, '2', 400, 900, 'C2'),
  ];

  it('matches identical text first, then path and span, then the clause holding most of the span', () => {
    const matches = matchClauses(
      [
        old('a', '0', 0, 100, 'A'),
        old('b', '1', 100, 400, 'B-old'),
        old('c', '7', 450, 700, 'C-old'),
      ],
      next,
    );
    expect(matches.map((m) => [m.oldId, m.newOrdinal, m.how])).toEqual([
      ['a', 0, 'hash'],
      ['b', 1, 'path'],
      ['c', 2, 'overlap'],
    ]);
  });

  it('sends an empty page-number clause to the clause its position falls inside, or the one before it', () => {
    const matches = matchClauses(
      [
        old('page', '183', 420, 420, 'E'),
        old('after', '99', 5000, 5000, 'G'),
        old('before', '98', -5, -5, 'H'),
      ],
      next,
    );
    expect(matches).toEqual([
      { oldId: 'page', newOrdinal: 2, how: 'position' },
      { oldId: 'after', newOrdinal: 2, how: 'position' },
      { oldId: 'before', newOrdinal: null, how: 'none' },
    ]);
  });

  it('keeps text matches one-to-one so repeated boilerplate does not collapse onto one row', () => {
    const twins = [
      fresh(0, '1', 0, 50, 'SAME'),
      fresh(1, '2', 50, 100, 'SAME'),
    ];
    const matches = matchClauses(
      [old('x', '1', 0, 50, 'SAME'), old('y', '2', 50, 100, 'SAME')],
      twins,
    );
    expect(matches.map((m) => m.newOrdinal)).toEqual([0, 1]);
  });
});

describe('carryOver', () => {
  it('carries the model’s type and subject for a text or span match, never for a position match', () => {
    const o = old('m', '1', 0, 10, 'M', {
      clauseType: 'INDEMNITY',
      typeSource: 'MODEL',
      subject: 'Change of control',
      subjectSource: 'MODEL',
    });
    expect(carryOver(o, 'hash')).toEqual({
      clauseType: 'INDEMNITY',
      subject: 'Change of control',
    });
    expect(carryOver(o, 'position')).toEqual({});
    expect(carryOver(old('r', '1', 0, 10, 'R'), 'hash')).toEqual({});
  });
});
