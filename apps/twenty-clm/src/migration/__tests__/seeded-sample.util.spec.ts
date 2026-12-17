import { describe, expect, it } from 'vitest';

import { seededSample } from 'src/migration/seeded-sample.util';

describe('seededSample', () => {
  const ids = Array.from({ length: 50 }, (_, i) => `p${i}`);

  it('gives the same sample for the same seed, whatever the order of the ids', () => {
    const a = seededSample(ids, 20, 'run-1:endDate');
    const b = seededSample([...ids].reverse(), 20, 'run-1:endDate');
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(20);
  });

  it('gives another sample for another seed, and all ids when there are fewer', () => {
    expect(seededSample(ids, 20, 'run-1:value')).not.toEqual(
      seededSample(ids, 20, 'run-1:endDate'),
    );
    expect(seededSample(['a', 'b'], 20, 'x').sort()).toEqual(['a', 'b']);
  });
});
