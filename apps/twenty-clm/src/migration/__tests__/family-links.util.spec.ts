import { describe, expect, it } from 'vitest';

import {
  parentReference,
  proposeParents,
} from 'src/migration/family-links.util';

const msa =
  'MASTER SERVICES AGREEMENT\nThis Master Services Agreement is entered into as of March 1, 2024 by and between Northwind Analytics, Inc. and Harbor Freight Logistics LLC.';
const oldMsa =
  'MASTER SERVICES AGREEMENT\nThis Master Services Agreement is entered into as of June 5, 2019 by and between Northwind Analytics, Inc. and Harbor Freight Logistics LLC.';
const amendment =
  'FIRST AMENDMENT TO MASTER SERVICES AGREEMENT\nThis First Amendment to the Master Services Agreement dated March 1, 2024 (the "Agreement") between Northwind Analytics, Inc. and Harbor Freight Logistics LLC amends the Agreement as follows.';
const sow =
  'STATEMENT OF WORK NO. 1\nThis Statement of Work is issued under the Master Services Agreement dated as of the 1st day of March, 2024 between the parties.';

describe('parentReference', () => {
  it('reads the agreement and date a child names', () => {
    const fromAmendment = parentReference(amendment);
    expect(fromAmendment?.title.toLowerCase()).toBe(
      'master services agreement',
    );
    expect(fromAmendment?.date).toBe('2024-03-01');
    expect(parentReference(sow)).toEqual({
      title: 'Master Services Agreement',
      date: '2024-03-01',
    });
    expect(parentReference(msa)).toBeNull();
  });
});

describe('proposeParents', () => {
  it('links children to the one parent with the same title and date', () => {
    const proposals = proposeParents([
      { id: 'msa', opening: msa },
      { id: 'old-msa', opening: oldMsa },
      { id: 'amendment', opening: amendment, intent: 'AMENDMENT' },
      { id: 'sow', opening: sow },
    ]);
    expect(proposals).toEqual([
      expect.objectContaining({
        childId: 'amendment',
        parentId: 'msa',
        match: 'title and date',
      }),
      expect.objectContaining({
        childId: 'sow',
        parentId: 'msa',
        match: 'title and date',
      }),
    ]);
  });

  it('does not pick when only the title matches, or the parent is missing', () => {
    const noDate =
      'AMENDMENT NO. 2\nThis Amendment No. 2 to the Master Services Agreement between the parties is effective on signature.';
    const proposals = proposeParents([
      { id: 'msa', opening: msa },
      { id: 'old-msa', opening: oldMsa },
      { id: 'a2', opening: noDate },
      {
        id: 'lease-amendment',
        opening:
          'FIRST AMENDMENT TO OFFICE LEASE\nThis amends the Office Lease dated May 2, 2018.',
      },
    ]);
    expect(proposals.find((p) => p.childId === 'a2')).toMatchObject({
      parentId: null,
      match: 'ambiguous',
    });
    expect(
      proposals.find((p) => p.childId === 'lease-amendment'),
    ).toMatchObject({ parentId: null, match: 'not found' });
  });
});
