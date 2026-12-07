import PizZip from 'pizzip';

type Para = { text: string; bold?: boolean; style?: string; lines?: string[] };
const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const paragraph = ({ text, bold, style, lines }: Para) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}${lines ? lines.map((l) => `<w:t xml:space="preserve">${esc(l)}</w:t>`).join('<w:br/>') : `<w:t xml:space="preserve">${esc(text)}</w:t>`}</w:r></w:p>`;

export const buildDocx = (paragraphs: Para[]): Buffer => {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${paragraphs.map(paragraph).join('')}</w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' }) as Buffer;
};

/** A .docx the way pandoc writes one from EDGAR HTML: numbered clauses as plain text, a bold title, a lettered sub-list. */
export const buildNumberedDocx = (): Buffer =>
  buildDocx([
    { text: 'Exhibit 10.1' },
    { text: 'HYDROGEN SUPPLY AGREEMENT', bold: true },
    {
      text: 'This Hydrogen Supply Agreement (this "Agreement") is made and entered into as of March 1, 2024 (the "Effective Date"), by and between Plug Power Inc., a Delaware corporation ("Plug"), and Olin Corporation, a Virginia corporation ("Supplier").',
    },
    {
      text: '1. Definitions. In this Agreement, "Product" means liquid hydrogen meeting the specification in Schedule 1.',
    },
    {
      text: '2. Term. This Agreement shall commence on the Effective Date and continue until December 31, 2029, unless terminated earlier.',
    },
    {
      text: '2.1 Renewal. The term renews automatically for successive one (1) year periods.',
    },
    {
      text: "2.2 Notice. Either party may terminate for convenience upon one hundred eighty (180) days' written notice to the address in Section 9.",
    },
    {
      text: '3. Pricing and Payment. Supplier shall invoice monthly. Prices are [***] per kilogram, not to exceed USD 1,250,000 per year.',
    },
    { text: '(a) Invoices are payable within thirty (30) days.' },
    { text: '(b) Late amounts bear interest at 1% per month.' },
    {
      text: '4. Limitation of Liability. Neither party shall be liable for consequential damages.',
    },
    {
      text: '5. Governing Law. This Agreement shall be governed by and construed in accordance with the laws of the State of New York.',
    },
    {
      text: 'IN WITNESS WHEREOF, the parties have executed this Agreement. Notices to legal@olin.com.',
    },
  ]);

/** The real preamble of a Plug Power amendment filed with the SEC (public), with the typography pandoc keeps. */
export const REAL_PREAMBLE =
  'THIS FIRST AMENDMENT TO PURCHASE AND SALE AGREEMENT (this “Amendment”), dated as of August 7, 2026 (the “First Amendment Effective Date”), is made and entered into by and among PLUG POWER INC., a Delaware corporation (“Plug Power”), PLUG PROJECT HOLDING CO., LLC, a Delaware limited liability company (“Holding Company”), PLUG POWER LIMESTONE, LLC, a Delaware limited liability company (“Limestone” and, together with Plug Power and Holding Company, individually and collectively, as applicable, the “Seller”), and STREAM U.S. DATA CENTERS, LLC, a Texas limited liability company (the “Purchaser”).  Seller and Purchaser are each a “Party” and collectively, the “Parties”.';

/** An amendment the way EDGAR exhibits read: header furniture, references to numbered sections inside sentences, a signature block of company names. */
export const buildAmendmentDocx = (): Buffer =>
  buildDocx([
    { text: 'EX-10.4 3 plug-20260630xex10d4.htm EX-10.4' },
    { text: 'FIRST AMENDMENT TO PURCHASE AND SALE AGREEMENT', bold: true },
    { text: REAL_PREAMBLE },
    { text: 'RECITALS', bold: true },
    {
      text: 'WHEREAS, the parties previously entered into that certain Purchase and Sale Agreement dated September 27, 2021 (the “Original Agreement”).',
    },
    { text: '1. Amendments.' },
    {
      text: 'Section 9.3.1 of the Original Agreement is hereby amended and restated in its entirety as follows:',
    },
    {
      text: '“Limestone shall pay Purchaser $500,000.00 within thirty (30) days.”',
    },
    {
      text: 'Section 8.7 of the Original Agreement is hereby amended by adding the following:',
    },
    {
      text: '(1) Grant of Easement and Easement Agreement for Transmission Facilities, dated June 1, 2023.',
    },
    {
      text: '(2) First Amendment to that certain Grant of Easement, dated January 8, 2025.',
    },
    {
      text: 'Section 9.2 (including the sub-sections) of the Original Agreement is hereby amended and restated.',
    },
    {
      text: '2. Ratification. Except as amended, the Original Agreement remains in full force.',
    },
    { text: '100 Dollars ($100) is acknowledged as consideration.' },
    { text: '[SIGNATURE PAGE FOLLOWS]' },
    {
      text: 'IN WITNESS WHEREOF, the Parties have caused this Amendment to be executed as of the First Amendment Effective Date.',
    },
    { text: 'PLUG POWER INC.,', bold: true },
    { text: 'a Delaware corporation' },
    { text: 'By: /s/ Jose Luis Crespo' },
    { text: 'PLUG POWER LIMESTONE, LLC,', bold: true },
    { text: 'a Delaware limited liability company' },
    { text: 'STREAM U.S. DATA CENTERS, LLC,', bold: true },
    { text: 'a Texas limited liability company' },
    { text: 'Exhibit A', bold: true },
    { text: 'Form of Easement.' },
  ]);

/** A pre-2001 EDGAR text filing the way pandoc renders a <pre> block: one paragraph, hard-wrapped lines, blank lines between paragraphs. */
export const buildTypewriterDocx = (): Buffer =>
  buildDocx([
    {
      text: '',
      lines: [
        '                        SUPPLY AGREEMENT',
        '',
        '     THIS SUPPLY AGREEMENT (the "Agreement") is made as of June 1, 1999',
        'between PLUG POWER, L.L.C., a Delaware limited liability company',
        '("Plug Power"), and GE FUEL CELL SYSTEMS, L.L.C. ("GEFCS").',
        '',
        '     1.   DEFINITIONS.  As used herein, the following terms shall have',
        'the meanings set forth below.',
        '',
        '     2.   TERM.  This Agreement shall commence on the date hereof and',
        'continue until December 31, 2014 unless earlier terminated.',
        '',
        '     3.   GOVERNING LAW.  This Agreement shall be governed by the laws',
        'of the State of New York.',
        '',
        '     IN WITNESS WHEREOF, the parties have executed this Agreement.',
        '',
        'PLUG POWER, L.L.C.',
        'By: /s/ Gary Mittleman',
      ],
    },
  ]);
