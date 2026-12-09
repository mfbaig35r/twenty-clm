import { describe, expect, it } from 'vitest';

import { classifyClause } from 'src/clauses/classify-clause.util';

describe('classifyClause', () => {
  it('falls back to the opening of the body', () => {
    expect(
      classifyClause(
        null,
        'The Supplier shall indemnify and hold harmless the Customer against all claims.',
      ),
    ).toBe('INDEMNITY');
    expect(classifyClause(null, 'Lorem ipsum.')).toBe('OTHER');
    expect(
      classifyClause(
        'PLUG POWER LIMESTONE, LLC,',
        'a Delaware limited liability company',
      ),
    ).toBe('OTHER');
    // Mentioning a jurisdiction or liability in passing is not a governing-law or liability clause.
    expect(
      classifyClause(
        'Tax Status',
        'The Company has timely filed all returns in each jurisdiction in which it is organized.',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause(
        null,
        'The Buyer is an entity duly organized under the laws of the jurisdiction of its organization.',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause(
        null,
        'This Agreement shall be governed by the laws of Delaware.',
      ),
    ).toBe('GOVERNING_LAW');
    expect(
      classifyClause(
        'Attorneys’ Fees',
        'The prevailing Party shall recover its reasonable attorneys’ fees.',
      ),
    ).toBe('DISPUTES');
    // from the heading audit of 2026-12-06
    expect(
      classifyClause(
        'CONFIDENTIAL INFORMATION HAS BEEN OMITTED PURSUANT TO RULE 406 UNDER THE',
        'Securities Act of 1933.',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause(
        'Warrant Register',
        'The Company shall keep a register of the Warrants.',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause('Representations and Warranties of the Company', '...'),
    ).toBe('WARRANTIES');
    expect(
      classifyClause(
        'Use of Term Loan Proceeds',
        'Borrower shall use the proceeds...',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause('Term', 'This Agreement continues for five years.'),
    ).toBe('TERM');
    expect(
      classifyClause("Brokers' Fees", 'No broker is entitled to a fee.'),
    ).toBe('OTHER');
    expect(
      classifyClause('Exercise Price', 'The exercise price is $7.50.'),
    ).toBe('OTHER');
    expect(classifyClause('Late Charges', 'A 1.5% charge applies.')).toBe(
      'PRICING',
    );
    expect(
      classifyClause(
        'No Undisclosed Liabilities',
        'The Company has no liabilities except...',
      ),
    ).toBe('OTHER');
    expect(classifyClause('Limitation of Liability', 'In no event...')).toBe(
      'LIABILITY',
    );
    expect(
      classifyClause(
        'Compliance with Applicable Law',
        'Each party shall comply...',
      ),
    ).toBe('OTHER');
    expect(
      classifyClause(
        'Consent to Jurisdiction',
        'The parties submit to the courts of New York.',
      ),
    ).toBe('DISPUTES');
  });

  it('types both spellings of change of control as assignment', () => {
    expect(
      classifyClause('Change in Control', 'If a Change in Control occurs...'),
    ).toBe('ASSIGNMENT');
    expect(classifyClause('Vesting; Change of Control', '...')).toBe(
      'ASSIGNMENT',
    );
  });
});
