import { describe, expect, it } from 'vitest';

import {
  buildAmendmentDocx,
  buildDocx,
  buildNumberedDocx,
  buildTypewriterDocx,
} from 'src/clauses/__tests__/clauses.fixture';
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
  });
});

describe('segmentDocx, numbers that are not clauses', () => {
  const doc = buildDocx([
    { text: 'SERVICES AGREEMENT', bold: true },
    { text: '1. Definitions. Words have the meanings given below.' },
    { text: '2. Term. This Agreement runs for one year.' },
    { text: '183.' },
    { text: 'Investment Property' },
    { text: '3. Fees. The Customer pays the fees in Schedule 1.' },
    { text: '4.' },
    { text: 'Notices. Notices go to the addresses in Schedule 2.' },
    { text: '12.' },
    {
      text: '5. Governing Law. This Agreement is governed by the laws of England.',
    },
  ]);
  const result = segmentDocx(doc);
  const paths = result.clauses.map((c) => c.clausePath);

  it('reads a top-level number far ahead of the sequence as a page number, not a clause', () => {
    expect(paths).not.toContain('183');
    // The paragraphs that followed the page number stay in the clause that was open.
    expect(result.clauses.find((c) => c.clausePath === '2')!.text).toContain(
      'Investment Property',
    );
  });

  it('keeps a bare next number whose heading is on the following line', () => {
    const notices = result.clauses.find((c) => c.clausePath === '4')!;
    expect(notices).toBeDefined();
    expect(notices.text).toContain('Notices');
  });

  it('drops a stray number with nothing after it instead of emitting an empty clause', () => {
    expect(paths).not.toContain('12');
    expect(result.clauses.every((c) => c.heading || c.text.trim())).toBe(true);
    expect(paths).toEqual(['0', '1', '2', '3', '4', '5']);
  });
});
