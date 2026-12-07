import { describe, expect, it } from 'vitest';

import {
  buildAmendmentDocx,
  buildDocx,
  buildNumberedDocx,
  buildTypewriterDocx,
  REAL_PREAMBLE,
} from 'src/clauses/__tests__/clauses.fixture';
import { classifyClause } from 'src/clauses/classify-clause.util';
import { extractEntities } from 'src/clauses/extract-entities.util';
import { segmentDocx } from 'src/clauses/segment-docx.util';
import { buildCommentedDocx } from 'src/utils/__tests__/fixtures/commented-docx.fixture';

describe('segmentDocx', () => {
  const result = segmentDocx(buildNumberedDocx());
  const by = Object.fromEntries(result.clauses.map((c) => [c.clausePath, c]));

  it('cuts numbered paper into a nested clause tree and loses nothing', () => {
    expect(result.fallback).toBe(false);
    expect(result.coverage).toBeGreaterThanOrEqual(0.98);
    expect(result.clauses.map((c) => c.clausePath)).toEqual([
      '0',
      '1',
      '2',
      '2.1',
      '2.2',
      '3',
      '3.a',
      '3.b',
      '4',
      '5',
      '6',
    ]);
    expect(by['2'].heading).toBe('Term');
    expect(by['2'].level).toBe(1);
    expect(by['2.2'].level).toBe(2);
    expect(by['3.a'].number).toBe('(a)');
    expect(by['3.a'].text).toContain('thirty (30) days');
  });

  it('types clauses from their headings', () => {
    expect(by['1'].clauseType).toBe('DEFINITIONS');
    expect(by['2'].clauseType).toBe('TERM');
    expect(by['2.2'].clauseType).toBe('NOTICES');
    expect(by['3'].clauseType).toBe('PRICING');
    expect(by['4'].clauseType).toBe('LIABILITY');
    expect(by['5'].clauseType).toBe('GOVERNING_LAW');
    expect(by['6'].clauseType).toBe('SIGNATURES');
    // (a) says 'invoices', so its own body types it; (b) has no heading and no telling phrase, so it takes the parent's type.
    expect(by['3.a'].clauseType).toBe('PAYMENT');
    expect(by['3.b'].clauseType).toBe('PRICING');
  });

  it('puts the title and the preamble before the first number', () => {
    // The bold title opens a clause of its own; the preamble paragraph belongs to it.
    expect(result.clauses[0].heading).toBe('HYDROGEN SUPPLY AGREEMENT');
    expect(result.clauses[0].text).toContain('by and between Plug Power Inc.');
    expect(
      result.plainText.slice(
        result.clauses[1].charStart,
        result.clauses[1].charStart + 14,
      ),
    ).toBe('1. Definitions');
  });

  it('hashes each clause and keeps offsets inside the plain text', () => {
    for (const c of result.clauses) {
      expect(c.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(c.charEnd).toBeGreaterThan(c.charStart);
    }
  });

  it('handles the tracked-changes fixture and ignores deleted text', () => {
    const r = segmentDocx(buildCommentedDocx());
    expect(r.plainText).toContain('45');
    expect(r.plainText).not.toContain('30 days');
    expect(r.coverage).toBeGreaterThanOrEqual(0.98);
  });
});

describe('extractEntities', () => {
  const result = segmentDocx(buildNumberedDocx());
  const preamble = extractEntities(result.clauses[0].text, { preamble: true });
  const term = extractEntities(
    result.clauses.find((c) => c.clausePath === '2')!.text,
  );
  const notice = extractEntities(
    result.clauses.find((c) => c.clausePath === '2.2')!.text,
  );
  const pricing = extractEntities(
    result.clauses.find((c) => c.clausePath === '3')!.text,
  );
  const law = extractEntities(
    result.clauses.find((c) => c.clausePath === '5')!.text,
  );
  const sigs = extractEntities(
    result.clauses.find((c) => c.clausePath === '6')!.text,
  );

  it('reads the parties with their short names from the preamble', () => {
    const parties = preamble
      .filter((e) => e.entityType === 'PARTY')
      .map((e) => [e.value, e.role]);
    expect(parties).toEqual(
      expect.arrayContaining([
        ['Plug Power Inc.', 'Plug'],
        ['Olin Corporation', 'Supplier'],
      ]),
    );
    expect(
      preamble
        .filter((e) => e.entityType === 'DEFINED_TERM')
        .map((e) => e.value),
    ).toEqual(expect.arrayContaining(['Agreement', 'Effective Date']));
    expect(preamble.find((e) => e.entityType === 'DATE')?.normalizedValue).toBe(
      '2024-03-01',
    );
  });

  it('reads dates, durations, amounts, law and emails with offsets that point at the text', () => {
    expect(term.find((e) => e.entityType === 'DATE')?.normalizedValue).toBe(
      '2029-12-31',
    );
    expect(
      notice.find((e) => e.entityType === 'DURATION')?.normalizedValue,
    ).toBe('180 days');
    expect(
      pricing.find((e) => e.entityType === 'AMOUNT')?.normalizedValue,
    ).toBe('USD 1250000');
    expect(
      law.find((e) => e.entityType === 'GOVERNING_LAW')?.normalizedValue,
    ).toBe('New York');
    expect(sigs.find((e) => e.entityType === 'EMAIL')?.value).toBe(
      'legal@olin.com',
    );
    const clauseText = result.clauses.find((c) => c.clausePath === '2')!.text;
    const d = term.find((e) => e.entityType === 'DATE')!;
    expect(clauseText.slice(d.charStart, d.charEnd)).toBe(d.value);
  });
});

describe('segmentDocx on an EDGAR amendment', () => {
  const result = segmentDocx(buildAmendmentDocx());
  const paths = result.clauses.map((c) => c.clausePath);

  it('skips EDGAR header furniture and the signature-page notice', () => {
    expect(result.plainText).toContain('plug-20260630xex10d4.htm');
    expect(
      result.clauses.some((c) => c.text.includes('plug-20260630xex10d4')),
    ).toBe(false);
    expect(
      result.clauses.some((c) => /SIGNATURE PAGE FOLLOWS/.test(c.text)),
    ).toBe(false);
  });

  it('does not mistake a sentence that starts with a section reference for a clause', () => {
    expect(result.clauses.some((c) => c.number === 'Section 9.3.1')).toBe(
      false,
    );
    expect(result.clauses.some((c) => c.number === 'Section 9.2')).toBe(false);
    const amendments = result.clauses.find((c) => c.clausePath === '1')!;
    expect(amendments.heading).toBe('Amendments');
    expect(amendments.text).toContain(
      'Section 9.3.1 of the Original Agreement',
    );
    expect(paths).toEqual(
      expect.arrayContaining(['0', '0.1', '1', '1.1', '1.2', '2', '3', '4']),
    );
  });

  it('keeps a bare number at the start of a sentence in the body', () => {
    expect(result.clauses.find((c) => c.clausePath === '2')!.text).toContain(
      '100 Dollars',
    );
  });

  it('absorbs the signature block into one Signatures clause and lets a schedule heading end it', () => {
    const signatures = result.clauses.find(
      (c) => c.clauseType === 'SIGNATURES',
    )!;
    expect(signatures.text).toContain('PLUG POWER INC.,');
    expect(signatures.text).toContain('STREAM U.S. DATA CENTERS, LLC,');
    expect(
      result.clauses.filter((c) => c.clauseType === 'LIABILITY'),
    ).toHaveLength(0);
    expect(result.clauses[result.clauses.length - 1].heading).toBe('Exhibit A');
    expect(result.clauses[result.clauses.length - 1].clauseType).toBe(
      'SCHEDULE',
    );
    // Header furniture and the signature-page notice are left out on purpose and count against coverage.
    expect(result.coverage).toBeGreaterThanOrEqual(0.95);
  });
});

describe('segmentDocx when the number is glued to the heading', () => {
  it('reads "1.LEASE; DEMO AGREEMENT." as clause 1', () => {
    const r = segmentDocx(
      buildDocx([
        { text: 'Microsoft Word - 33896895_4.docx' },
        { text: 'MASTER LEASE AGREEMENT', bold: true },
        { text: 'This Master Lease Agreement is made between A and B.' },
        {
          text: '1.LEASE; DEMO AGREEMENT. (a) Lessor agrees to lease to Lessee the Equipment.',
        },
        { text: '2.TERM. The term is 78 months.' },
        { text: '2024 shall be the base year for all adjustments.' },
      ]),
    );
    expect(r.clauses.map((c) => [c.clausePath, c.heading])).toEqual([
      ['0', 'MASTER LEASE AGREEMENT'],
      ['1', 'LEASE; DEMO AGREEMENT'],
      ['2', 'TERM'],
    ]);
    expect(r.clauses[2].text).toContain('2024 shall be the base year');
  });
});

describe('segmentDocx on a typewriter filing', () => {
  const result = segmentDocx(buildTypewriterDocx());
  it('reads numbering out of hard-wrapped text instead of falling back to blocks', () => {
    expect(result.fallback).toBe(false);
    const paths = result.clauses.map((c) => c.clausePath);
    expect(paths).toEqual(expect.arrayContaining(['1', '2', '3']));
    const term = result.clauses.find((c) => c.clausePath === '2')!;
    expect(term.heading).toBe('TERM');
    expect(term.clauseType).toBe('TERM');
    expect(term.text).toContain('continue until December 31, 2014');
    expect(result.clauses.find((c) => c.clausePath === '3')!.clauseType).toBe(
      'GOVERNING_LAW',
    );
    const parties = extractEntities(result.clauses[0].text, {
      preamble: true,
    }).filter((e) => e.entityType === 'PARTY');
    expect(parties.map((p) => [p.normalizedValue, p.role])).toEqual([
      ['Plug Power, L.L.C.', 'Plug Power'],
      ['Ge Fuel Cell Systems, L.L.C.', 'GEFCS'],
    ]);
  });
});

describe('extractEntities on a real preamble', () => {
  const entities = extractEntities(REAL_PREAMBLE, { preamble: true });
  const parties = entities.filter((e) => e.entityType === 'PARTY');

  it('reads all four parties with their short names and tidies their names', () => {
    expect(parties.map((p) => [p.normalizedValue, p.role])).toEqual([
      ['Plug Power Inc.', 'Plug Power'],
      ['Plug Project Holding Co., LLC', 'Holding Company'],
      ['Plug Power Limestone, LLC', 'Limestone'],
      ['Stream U.S. Data Centers, LLC', 'Purchaser'],
    ]);
    for (const p of parties)
      expect(REAL_PREAMBLE.slice(p.charStart, p.charEnd)).toBe(p.value);
  });

  it('reads the dates and defined terms around them', () => {
    expect(entities.find((e) => e.entityType === 'DATE')?.normalizedValue).toBe(
      '2026-08-07',
    );
    expect(
      entities
        .filter((e) => e.entityType === 'DEFINED_TERM')
        .map((e) => e.value),
    ).toEqual(
      expect.arrayContaining([
        'Amendment',
        'First Amendment Effective Date',
        'Party',
        'Parties',
      ]),
    );
  });

  it('cuts descriptors hanging off a party name', () => {
    const e = extractEntities(
      'This Release is made between Walmart Inc. on its behalf and on behalf of its Affiliates (“Walmart”) and Plug Power Inc. (“Plug Power”).',
      { preamble: true },
    );
    expect(
      e.filter((x) => x.entityType === 'PARTY').map((x) => [x.value, x.role]),
    ).toEqual([
      ['Walmart Inc.', 'Walmart'],
      ['Plug Power Inc.', 'Plug Power'],
    ]);
    const f = extractEntities(
      'AGREEMENT between Joh. Vaillant GmbH u. Co., Berghauser Strasse 40, 42859 Remscheid, Germany ("Vaillant"), and PLUG POWER, LLC ("PP") and Gerard L. Conway, Jr., as ("Executive").',
      { preamble: true },
    );
    expect(
      f
        .filter((x) => x.entityType === 'PARTY')
        .map((x) => [x.normalizedValue, x.role]),
    ).toEqual([
      ['Joh. Vaillant GmbH u. Co.', 'Vaillant'],
      ['Plug Power, LLC', 'PP'],
      ['Gerard L. Conway, Jr.', 'Executive'],
    ]);
  });

  it('reads a definitions list written as "Term" means', () => {
    const e = extractEntities(
      '"Class A Membership Interests" means the Class A Membership Interests as defined in the Company\'s LLC Agreement.\n"Closing Date" means February 16, 1999, or such other day as the parties agree.\n"Person" shall include any natural person, corporation or trust.\n(a) “Affiliate” has the meaning given in Rule 405.',
    );
    expect(
      e.filter((x) => x.entityType === 'DEFINED_TERM').map((x) => x.value),
    ).toEqual([
      'Class A Membership Interests',
      'Closing Date',
      'Person',
      'Affiliate',
    ]);
    expect(e.find((x) => x.entityType === 'DATE')?.normalizedValue).toBe(
      '1999-02-16',
    );
  });

  it('reads governing law with a comma or a construction clause in the way, and dates written as the 14th day of January, 1999', () => {
    const law = extractEntities(
      'This Agreement shall be construed in accordance with, and governed by, the laws of the State of New York, without giving effect to conflicts principles.',
    );
    expect(
      law.find((x) => x.entityType === 'GOVERNING_LAW')?.normalizedValue,
    ).toBe('New York');
    const law3 = extractEntities(
      'This is a New York contract and shall be construed under and be governed in all respects by the laws of the state of New York.',
    );
    expect(
      law3.find((x) => x.entityType === 'GOVERNING_LAW')?.normalizedValue,
    ).toBe('New York');
    const law2 = extractEntities(
      'This Warrant shall be governed by and construed under the laws of Delaware.',
    );
    expect(
      law2.find((x) => x.entityType === 'GOVERNING_LAW')?.normalizedValue,
    ).toBe('Delaware');
    const date = extractEntities(
      'executed this modification as of the 14th day of January, 1999.',
    );
    expect(date.find((x) => x.entityType === 'DATE')?.normalizedValue).toBe(
      '1999-01-14',
    );
  });

  it('keeps durations to the number words and trims amounts', () => {
    const e = extractEntities(
      'Seller shall pay no later than five (5) Business Days after notice the sum of $7,750,000, plus interest.',
    );
    expect(e.find((x) => x.entityType === 'DURATION')?.value).toBe(
      'five (5) Business Days',
    );
    expect(e.find((x) => x.entityType === 'AMOUNT')?.value).toBe('$7,750,000');
  });
});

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
});
