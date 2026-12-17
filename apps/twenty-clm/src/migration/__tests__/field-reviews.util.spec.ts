import { describe, expect, it } from 'vitest';

import { fieldReviews } from 'src/migration/field-reviews.util';

const proposal = (
  id: string,
  over: Partial<Parameters<typeof fieldReviews>[1][number]> = {},
) => ({
  id,
  contractId: `c-${id}`,
  contractName: `Contract ${id}`,
  proposedValue: '2026-12-31',
  currentValue: '',
  confidence: 0.95,
  verification: 'VERIFIED',
  quote: 'expires on December 31, 2026',
  status: 'PROPOSED',
  field: 'endDate',
  autoAccepted: false,
  ...over,
});

describe('fieldReviews', () => {
  const proposals = [
    ...Array.from({ length: 30 }, (_, i) => proposal(`e${i}`)),
    proposal('auto', { status: 'ACCEPTED', autoAccepted: true }),
    proposal('weak', { confidence: 0.6 }),
    proposal('unverified', { verification: 'UNVERIFIED' }),
    proposal('v1', { field: 'value', proposedValue: '80000000' }),
  ];

  it('samples per field from what a person could decide, and keeps the rest to strong verified values', () => {
    const [endDate, value] = fieldReviews('run-1', proposals);
    expect(endDate?.field).toBe('endDate');
    expect(endDate?.sample).toHaveLength(20);
    expect(endDate?.sample.some((p) => p.id === 'auto')).toBe(false);
    expect(endDate?.autoAccepted).toBe(1);
    expect(endDate?.restIds).not.toContain('weak');
    expect(endDate?.restIds).not.toContain('unverified');
    expect(
      endDate?.restIds.some((id) => endDate.sample.some((p) => p.id === id)),
    ).toBe(false);
    expect(value).toMatchObject({ field: 'value', pending: 1 });
  });

  it('draws the same sample on every load', () => {
    const once = fieldReviews('run-1', proposals)[0]?.sample.map((p) => p.id);
    const again = fieldReviews(
      'run-1',
      [...proposals].reverse(),
    )[0]?.sample.map((p) => p.id);
    expect(again).toEqual(once);
  });
});
