import { describe, expect, it } from 'vitest';

import { coverageBlock } from 'src/clauses/clause-coverage.util';

describe('coverageBlock', () => {
  it('supports a claim of absence only when every version is indexed and nothing was capped', () => {
    const full = coverageBlock(
      'latest version of 3 contracts',
      [
        { clauseCount: 10, clauseCoverage: 0.99 },
        { clauseCount: 5, clauseCoverage: 1 },
        { clauseCount: 300, clauseCoverage: 0.95 },
      ],
      false,
    );
    expect(full).toEqual({
      scope: 'latest version of 3 contracts',
      versions_in_scope: 3,
      versions_indexed: 3,
      versions_unindexed: 0,
      versions_block_segmented: 1,
      claim_of_absence_supported: true,
    });
    expect(
      coverageBlock('x', [{ clauseCount: 10, clauseCoverage: 1 }], true)
        .claim_of_absence_supported,
    ).toBe(false);
  });

  it('counts unindexed versions and refuses the claim', () => {
    const partial = coverageBlock(
      'one contract',
      [
        { clauseCount: null, clauseCoverage: null },
        { clauseCount: 0, clauseCoverage: null },
        { clauseCount: 12, clauseCoverage: 0.99 },
      ],
      false,
    );
    expect(partial.versions_unindexed).toBe(2);
    expect(partial.versions_indexed).toBe(1);
    expect(partial.claim_of_absence_supported).toBe(false);
  });

  it('never supports a claim over an empty scope', () => {
    expect(coverageBlock('nothing', [], false).claim_of_absence_supported).toBe(
      false,
    );
  });
});
