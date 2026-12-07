import { describe, expect, it } from 'vitest';

import {
  buildNumberedDocx,
  buildTypewriterDocx,
  REAL_PREAMBLE,
} from 'src/clauses/__tests__/clauses.fixture';
import { extractEntities } from 'src/clauses/extract-entities.util';
import { segmentDocx } from 'src/clauses/segment-docx.util';

describe('extractEntities', () => {
  const result = segmentDocx(buildNumberedDocx());
  const preamble = extractEntities(result.clauses[0].text, { preamble: true });
  const textAt = (path: string) =>
    result.clauses.find((c) => c.clausePath === path)?.text ?? '';
  const term = extractEntities(textAt('2'));
  const notice = extractEntities(textAt('2.2'));
  const pricing = extractEntities(textAt('3'));
  const law = extractEntities(textAt('5'));
  const sigs = extractEntities(textAt('6'));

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
    const d = term.find((e) => e.entityType === 'DATE');
    expect(d).toBeDefined();
    if (d) expect(textAt('2').slice(d.charStart, d.charEnd)).toBe(d.value);
  });
});

describe('extractEntities on a typewriter filing', () => {
  const result = segmentDocx(buildTypewriterDocx());
  it('reads the parties and their short names from a hard-wrapped preamble', () => {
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
