import { describe, expect, it } from 'vitest';

import {
  condenseRuns,
  diffClauses,
  diffWords,
  similarity,
  type DiffClause,
} from 'src/clauses/diff-clauses.util';

const clause = (
  id: string,
  clausePath: string,
  heading: string | null,
  bodyText: string,
  ordinal: number,
): DiffClause => ({
  id,
  clausePath,
  heading,
  clauseType: 'OTHER',
  text: heading ? `${heading}\n${bodyText}` : bodyText,
  sha256: `h:${heading}:${bodyText}`,
  ordinal,
});

describe('diffWords', () => {
  it('marks the words that changed and keeps the rest', () => {
    const runs = diffWords(
      'payable within thirty (30) days of invoice',
      'payable within forty-five (45) days of invoice',
    );
    expect(
      runs.map((r) => [r.kind, r.text.trim()]).filter((r) => r[0] !== 'same'),
    ).toEqual([
      ['removed', 'thirty (30)'],
      ['added', 'forty-five (45)'],
    ]);
    expect(
      runs
        .map((r) => r.text)
        .join('')
        .replace(/forty-five \(45\)/, ''),
    ).toContain('payable within');
  });
});

describe('diffWords on a long clause', () => {
  it('finds an edit deep inside a clause longer than the LCS window and keeps the surrounding text', () => {
    const filler = Array.from({ length: 6000 }, (_, i) => `word${i}`).join(' ');
    const a = `${filler} The notice period is ten (10) days. ${filler}`;
    const b = `${filler} The notice period is twenty-five (25) days. ${filler}`;
    const runs = diffWords(a, b);
    expect(
      runs.filter((r) => r.kind !== 'same').map((r) => [r.kind, r.text.trim()]),
    ).toEqual([
      ['removed', 'ten (10)'],
      ['added', 'twenty-five (25)'],
    ]);
    expect(runs.map((r) => (r.kind === 'removed' ? '' : r.text)).join('')).toBe(
      b,
    );
    const condensed = condenseRuns(runs);
    expect(condensed[0].text).toContain('[…]');
    expect(condensed[0].text.length).toBeLessThan(400);
  });
});

describe('similarity', () => {
  it('rates an edit high and a different clause low', () => {
    expect(
      similarity(
        'The Supplier shall deliver the Product to the Buyer at the Delivery Point',
        'The Supplier shall deliver the Product to the Buyer at the agreed Delivery Point',
      ),
    ).toBeGreaterThan(0.7);
    expect(
      similarity(
        'The Supplier shall deliver the Product to the Buyer',
        'This Agreement is governed by the laws of New York',
      ),
    ).toBeLessThan(0.2);
  });
});

describe('diffClauses', () => {
  const v1 = [
    clause('a1', '1', 'Definitions', 'Terms have the meanings below.', 0),
    clause(
      'a2',
      '2',
      'Term',
      'This Agreement runs until December 31, 2029.',
      1,
    ),
    clause(
      'a3',
      '3',
      'Payment',
      'Invoices are payable within thirty (30) days.',
      2,
    ),
    clause(
      'a4',
      '4',
      'Confidentiality',
      "Each party keeps the other's information confidential.",
      3,
    ),
    clause('a5', '5', 'Governing Law', 'New York law governs.', 4),
  ];
  const v2 = [
    clause('b1', '1', 'Definitions', 'Terms have the meanings below.', 0),
    clause(
      'b2',
      '2',
      'Term',
      'This Agreement runs until December 31, 2031.',
      1,
    ),
    clause(
      'b3',
      '3',
      'Insurance',
      'Supplier maintains insurance of USD 5,000,000.',
      2,
    ),
    clause(
      'b4',
      '4',
      'Payment',
      'Invoices are payable within thirty (30) days.',
      3,
    ),
    clause('b5', '5', 'Governing Law', 'New York law governs.', 4),
  ];
  const { changes, summary } = diffClauses(v1, v2);
  const by = (status: string) => changes.filter((c) => c.status === status);

  it('tells added, removed, changed, renumbered and unchanged apart', () => {
    expect(summary).toEqual({
      added: 1,
      removed: 1,
      changed: 1,
      renumbered: 1,
      unchanged: 2,
    });
    expect(by('added')[0].to?.heading).toBe('Insurance');
    expect(by('removed')[0].from?.heading).toBe('Confidentiality');
    expect(by('changed')[0].from?.heading).toBe('Term');
    expect(by('renumbered')[0].from?.clausePath).toBe('3');
    expect(by('renumbered')[0].to?.clausePath).toBe('4');
  });

  it("gives a word diff only for changed clauses, in the newer version's order", () => {
    const changed = by('changed')[0];
    expect(
      changed.words.filter((w) => w.kind !== 'same').map((w) => w.text.trim()),
    ).toEqual(['2029.', '2031.']);
    expect(by('unchanged').every((c) => c.words.length === 0)).toBe(true);
    expect(changes.map((c) => (c.to ?? c.from)!.heading)).toEqual([
      'Definitions',
      'Term',
      'Insurance',
      'Confidentiality',
      'Payment',
      'Governing Law',
    ]);
  });

  it('matches a renumbered and edited clause by its text when the heading is gone', () => {
    const r = diffClauses(
      [
        clause(
          'x',
          '7',
          null,
          'The Supplier shall deliver the Product to the Buyer at the Delivery Point on the agreed date.',
          0,
        ),
      ],
      [
        clause(
          'y',
          '8',
          null,
          'The Supplier shall deliver the Product to the Buyer at the agreed Delivery Point on the agreed date.',
          0,
        ),
      ],
    );
    expect(r.summary).toEqual({
      added: 0,
      removed: 0,
      changed: 1,
      renumbered: 0,
      unchanged: 0,
    });
    expect(r.changes[0].similarity).toBeGreaterThan(0.5);
  });

  it('does not confuse clauses that share a path because an exhibit restarts the numbering', () => {
    const v1 = [
      clause(
        'm1',
        '1',
        null,
        'A Lease for the applicable Equipment, substantially in the form of Exhibit A.',
        0,
      ),
      clause(
        'm2',
        '2',
        null,
        'A Certificate of Acceptance for the applicable Equipment.',
        1,
      ),
      clause(
        'e1',
        '1',
        null,
        'Description of Equipment: GenDrive Fuel Cells located at the Site.',
        2,
      ),
      clause(
        'e2',
        '2',
        null,
        'The Termination Values are as set out on Attachment #3.',
        3,
      ),
    ];
    const v2 = [
      clause(
        'n1',
        '1',
        null,
        'A Lease for the applicable Equipment, substantially in the form of Exhibit A.',
        0,
      ),
      clause(
        'n2',
        '2',
        null,
        'A Certificate of Acceptance for the applicable Equipment.',
        1,
      ),
      clause(
        'n3',
        '3',
        null,
        'Insurance. Lessee shall maintain commercial general liability insurance of USD 5,000,000.',
        2,
      ),
      clause(
        'f1',
        '1',
        null,
        'Description of Equipment: GenDrive Fuel Cells located at the Site.',
        3,
      ),
      clause(
        'f2',
        '2',
        null,
        'The Termination Values are as set out on Attachment #3.',
        4,
      ),
    ];
    const r = diffClauses(v1, v2);
    expect(r.summary).toEqual({
      added: 1,
      removed: 0,
      changed: 0,
      renumbered: 0,
      unchanged: 4,
    });
    expect(r.changes.find((c) => c.status === 'added')?.to?.text).toContain(
      'Insurance',
    );
  });
});
