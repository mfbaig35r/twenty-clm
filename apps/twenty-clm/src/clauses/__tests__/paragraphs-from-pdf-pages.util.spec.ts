import { describe, expect, it } from 'vitest';

import { paragraphsFromPdfPages } from 'src/clauses/paragraphs-from-pdf-pages.util';
import { type PdfTextItem } from 'src/types/pdf-text-item';

// A page of 11-point lines, 16 points apart, from the top; `gap` adds space above a line, `x` indents it.
const page = (
  lines: { text: string; gap?: number; x?: number; width?: number }[],
): PdfTextItem[] => {
  let y = 720;
  return lines.map((l) => {
    y -= 16 + (l.gap ?? 0);
    return {
      str: l.text,
      x: l.x ?? 72,
      y,
      width: l.width ?? 468,
      height: 11,
    };
  });
};

const texts = (pages: PdfTextItem[][]) =>
  paragraphsFromPdfPages(pages).map((p) => p.text);

describe('paragraphsFromPdfPages', () => {
  it('joins wrapped lines and breaks where the gap widens', () => {
    expect(
      texts([
        page([
          { text: 'The Supplier will provide the Services described in' },
          { text: 'each Statement of Work.', width: 120 },
          { text: 'The Customer will pay the Fees.', gap: 10, width: 160 },
        ]),
      ]),
    ).toEqual([
      'The Supplier will provide the Services described in each Statement of Work.',
      'The Customer will pay the Fees.',
    ]);
  });

  it('opens a paragraph at a clause number only after a finished line', () => {
    expect(
      texts([
        page([
          { text: '2. Term. This Agreement continues for thirty-six' },
          { text: '(36) months and renews for twelve (12) month' },
          { text: 'periods.', width: 40 },
          {
            text: '(a) Either party may terminate for convenience.',
            width: 300,
          },
        ]),
      ]),
    ).toEqual([
      '2. Term. This Agreement continues for thirty-six (36) months and renews for twelve (12) month periods.',
      '(a) Either party may terminate for convenience.',
    ]);
  });

  it('rejoins a word hyphenated at a line end', () => {
    expect(
      texts([
        page([
          { text: 'The parties acknowledge the confiden-' },
          { text: 'tiality of the terms.', width: 120 },
        ]),
      ]),
    ).toEqual(['The parties acknowledge the confidentiality of the terms.']);
  });

  it('keeps headings apart and gives a bare article its title', () => {
    expect(
      texts([
        page([
          { text: 'ARTICLE 5', x: 270, width: 60 },
          { text: 'ALLOWABLE USE', x: 255, width: 90 },
          { text: 'Tenant may use the premises for offices.', width: 220 },
        ]),
      ]),
    ).toEqual([
      'ARTICLE 5 ALLOWABLE USE',
      'Tenant may use the premises for offices.',
    ]);
  });

  it('drops running headers and footers that recur across pages', () => {
    const withFurniture = (body: string, n: number) => [
      { str: 'Acme / Beta MSA', x: 400, y: 760, width: 100, height: 8 },
      ...page([{ text: body, width: 200 }]),
      { str: `Page ${n} of 3`, x: 280, y: 40, width: 50, height: 8 },
    ];
    expect(
      texts([
        withFurniture('First page text.', 1),
        withFurniture('Second page text.', 2),
        withFurniture('Third page text.', 3),
      ]),
    ).toEqual(['First page text.', 'Second page text.', 'Third page text.']);
  });

  it('runs a sentence on across a page break', () => {
    expect(
      texts([
        page([
          { text: 'Each party will hold the other party’s information in' },
        ]),
        page([{ text: 'confidence for five years.', width: 140 }]),
      ]),
    ).toEqual([
      'Each party will hold the other party’s information in confidence for five years.',
    ]);
  });

  it('drops control characters a PDF draws bullets with', () => {
    expect(
      texts([page([{ text: '\u0000 ● Six (6) dock seals.', width: 150 }])]),
    ).toEqual(['● Six (6) dock seals.']);
  });

  it('finds nothing on a page with no text layer', () => {
    expect(texts([[], []])).toEqual([]);
  });
});
