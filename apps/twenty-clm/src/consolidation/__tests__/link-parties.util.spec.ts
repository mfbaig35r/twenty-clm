import { describe, expect, it } from 'vitest';

import {
  personMatchKey,
  planPartyLinks,
  splitPersonName,
} from 'src/consolidation/link-parties.util';

const ours = ['DocuSign, Inc.', 'DocuSign'];

describe('planPartyLinks', () => {
  it('links one named executive to an existing or new Person and ignores our own entity', () => {
    const plan = planPartyLinks(
      [
        {
          id: 'a',
          name: 'Severance Agreement',
          parties: [
            { value: 'DOCUSIGN, INC.', role: 'company' },
            { value: 'Steve Shute', role: 'executive' },
          ],
        },
        {
          id: 'b',
          name: 'Offer Letter',
          parties: [{ value: 'Inhi Cho Suh', role: 'executive' }],
        },
      ],
      ours,
      [{ id: 'p1', firstName: 'Stephen', lastName: 'Shute' }],
      [],
    );
    expect(plan[0]).toMatchObject({
      action: 'link_person',
      party: 'Steve Shute',
      existingId: 'p1',
    });
    expect(plan[1]).toMatchObject({
      action: 'link_person',
      party: 'Inhi Cho Suh',
      existingId: null,
    });
  });

  it('links one named company, reports several parties, and leaves plans and blank forms alone', () => {
    const plan = planPartyLinks(
      [
        {
          id: 'c',
          name: 'Letter agreement',
          parties: [{ value: '[Dealer]', role: 'dealer' }],
        },
        {
          id: 'd',
          name: 'Equity Incentive Plan',
          parties: [{ value: 'DocuSign, Inc.', role: 'company' }],
        },
        {
          id: 'e',
          name: 'Grant Notice',
          parties: [{ value: 'Participant', role: 'participant' }],
        },
        {
          id: 'f',
          name: 'Sublease',
          parties: [
            {
              value: 'Vista Real Estate Development LLC',
              role: 'counterparty',
            },
          ],
        },
        {
          id: 'g',
          name: 'Severance Plan',
          parties: [
            { value: 'Cynthia Gaylor', role: 'executive' },
            { value: 'Dan Springer', role: 'executive' },
          ],
        },
      ],
      ours,
      [],
      [{ id: 'co1', name: 'Vista Real Estate Development, L.L.C.' }],
    );
    expect(plan.map((p) => p.action)).toEqual([
      'none',
      'none',
      'none',
      'link_company',
      'ambiguous',
    ]);
    expect(plan[3].existingId).toBe('co1');
    expect(plan[4].candidates).toEqual(['Cynthia Gaylor', 'Dan Springer']);
  });

  it('splits names and keys them by surname and initial', () => {
    expect(splitPersonName('Inhi Cho Suh')).toEqual({
      firstName: 'Inhi Cho',
      lastName: 'Suh',
    });
    expect(splitPersonName('Neil Hudspith, Jr.')).toEqual({
      firstName: 'Neil',
      lastName: 'Hudspith',
    });
    expect(personMatchKey('Steve', 'Shute')).toBe(
      personMatchKey('Stephen', 'Shute'),
    );
    expect(personMatchKey('Jim', 'Shaughnessy')).toBe('shaughnessy|j');
  });
});
