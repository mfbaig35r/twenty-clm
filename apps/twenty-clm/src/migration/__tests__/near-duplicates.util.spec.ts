import { describe, expect, it } from 'vitest';

import { nearDuplicateGroups } from 'src/migration/near-duplicates.util';

const words = (n: number, seed: number) =>
  Array.from(
    { length: n },
    (_, i) => `w${(i * 7919 + seed * 104729) % 5003}`,
  ).join(' ');

describe('nearDuplicateGroups', () => {
  const agreement = `MASTER SERVICES AGREEMENT. ${words(600, 1)}`;
  const signed = `${agreement} By: /s/ Jane Roe, Chief Executive Officer`;
  const draft = `DRAFT ${agreement.replace('w', 'x')} By: ____________`;
  const other = `LEASE AGREEMENT. ${words(600, 2)}`;

  it('groups a draft with its signed copy and leaves other documents alone', () => {
    const groups = nearDuplicateGroups([
      { id: 'signed', text: signed },
      { id: 'draft', text: draft },
      { id: 'lease', text: other },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.ids.sort()).toEqual(['draft', 'signed']);
    expect(groups[0]?.pairs[0]?.similarity).toBeGreaterThan(0.9);
  });

  it('joins three copies into one group', () => {
    const groups = nearDuplicateGroups([
      { id: 'a', text: agreement },
      { id: 'b', text: signed },
      { id: 'c', text: draft },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.ids.sort()).toEqual(['a', 'b', 'c']);
  });

  it('does not judge documents too short to compare', () => {
    expect(
      nearDuplicateGroups([
        { id: 'a', text: 'Exhibit 10.1' },
        { id: 'b', text: 'Exhibit 10.1' },
      ]),
    ).toEqual([]);
  });
});
