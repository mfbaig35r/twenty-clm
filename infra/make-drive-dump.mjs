// Builds a synthetic shared-drive dump from the public EDGAR samples, with the outcome each file should get, to
// test the migration tool against: nested folders, Word and PDF copies, exact duplicates, a scan, a damaged and an
// empty PDF, system files, an old .doc and files that are not contracts.
//   node infra/make-drive-dump.mjs <out folder> [--stored <pdf already stored in the workspace>]
// Writes <out>/drive/..., <out>/expected.json ({ path: { outcome, reading } }) and <out>/expected-groups.json (the
// merges and parent links a person should be offered). Needs pandoc on PATH.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error('usage: node infra/make-drive-dump.mjs <out folder> [--stored <pdf>]');
const storedPdf = args.includes('--stored') ? args[args.indexOf('--stored') + 1] : null;
const samples = new URL('./samples/edgar/', import.meta.url).pathname;
const drive = path.join(out, 'drive');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'drive-dump-'));
fs.rmSync(drive, { recursive: true, force: true });
const expected = {};
const put = (rel, bytes, outcome, reading) => {
  const file = path.join(drive, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  expected[rel] = { outcome, reading };
};

const browser = await chromium.launch();
const page = await browser.newPage();
const toPdf = async (html) => {
  await page.setContent(html);
  return page.pdf({ format: 'Letter', margin: { top: '1in', bottom: '1in', left: '1in', right: '1in' } });
};
const toDocx = (html, name) => {
  const src = path.join(tmp, `${name}.html`);
  const dst = path.join(tmp, `${name}.docx`);
  fs.writeFileSync(src, html);
  execFileSync('pandoc', [src, '-f', 'html', '-t', 'docx', '-o', dst], { stdio: 'ignore' });
  return fs.readFileSync(dst);
};

const files = fs.readdirSync(samples).filter((f) => /\.(txt|htm|html)$/i.test(f)).sort();
const kept = [];
for (const [i, f] of files.entries()) {
  const raw = fs.readFileSync(path.join(samples, f), 'latin1');
  const html = /\.html?$/i.test(f) ? raw : `<html><body><pre>${raw.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></body></html>`;
  const year = f.slice(0, 4);
  const name = f.replace(/\.[^.]+$/, '').replace(/_[0-9a-z-]+$/i, '').replace(/_/g, ' ');
  // Alternate: Word for even, PDF for odd, so both readers are exercised across the dump.
  const asPdf = i % 2 === 1;
  const rel = `Legal/Contracts/${year}/${name}.${asPdf ? 'pdf' : 'docx'}`;
  const bytes = asPdf ? await toPdf(html) : toDocx(html, `s${i}`);
  put(rel, bytes, 'CREATED', asPdf ? 'PDF_TEXT' : 'WORD');
  kept.push({ rel, bytes, html, asPdf });
}

// Exact duplicates: a copy in an old folder, and a "Copy of" beside the original.
put(`Old Drive/Archive/${path.basename(kept[0].rel)}`, kept[0].bytes, 'DUPLICATE', 'WORD');
put(path.join(path.dirname(kept[1].rel), `Copy of ${path.basename(kept[1].rel)}`), kept[1].bytes, 'DUPLICATE', 'PDF_TEXT');

// A scan: the first page of a filing as an image, printed to PDF with no text layer.
await page.setViewportSize({ width: 816, height: 1056 });
await page.setContent(kept[2].html);
const image = await page.screenshot({ type: 'png' });
put('Legal/Scans/Signed lease (scan).pdf', await toPdf(`<html><body style="margin:0"><img src="data:image/png;base64,${image.toString('base64')}" style="width:100%"></body></html>`), 'CREATED', 'PDF_SCAN');
// One agreement's family: the signed MSA, a Word draft of it, an amendment and a statement of work that name it, and
// an older MSA with the same title and another date, so only the date tells the parents apart.
const msaHtml = fs.readFileSync(new URL('../apps/twenty-clm/src/clauses/__tests__/fixtures/numbered-agreement.html', import.meta.url), 'utf8');
const signatures = (signed) => ['Northwind Analytics, Inc.', 'Harbor Freight Logistics LLC']
  .map((party, i) => `<p>${party}</p><p>By: ${signed ? `/s/ ${['Jane Roe', 'Sam Lee'][i]}` : '____________________'}</p><p>Name: ${signed ? ['Jane Roe', 'Sam Lee'][i] : '____________________'}</p>`)
  .join('');
const signedMsa = msaHtml.replace('</body>', `${signatures(true)}</body>`);
const draftMsa = msaHtml
  .replace('<h1>MASTER SERVICES AGREEMENT</h1>', '<p>DRAFT 2/14/2024 - FOR DISCUSSION</p><h1>MASTER SERVICES AGREEMENT</h1>')
  .replace('forty-five (45) days', 'thirty (30) days')
  .replace('</body>', `${signatures(false)}</body>`);
const family = 'Legal/Contracts/Northwind';
put(`${family}/MSA - Northwind (signed).pdf`, await toPdf(signedMsa), 'CREATED', 'PDF_TEXT');
put(`${family}/MSA - Northwind (draft).docx`, toDocx(draftMsa, 'draft-msa'), 'CREATED', 'WORD');
const doc = (title, body) => `<html><body><h1>${title}</h1>${body.map((p) => `<p>${p}</p>`).join('')}${signatures(true)}</body></html>`;
put(`${family}/First Amendment to MSA.pdf`, await toPdf(doc('FIRST AMENDMENT TO MASTER SERVICES AGREEMENT', [
  'This First Amendment (the "Amendment") to the Master Services Agreement dated March 1, 2024 (the "Agreement") between Northwind Analytics, Inc. ("Supplier") and Harbor Freight Logistics LLC ("Customer") is entered into as of September 1, 2024.',
  '1. Fees. Section 3 of the Agreement is amended so that Customer will pay each undisputed invoice within sixty (60) days of receipt.',
  '2. Term. The initial term in Section 2 of the Agreement is extended to forty-eight (48) months.',
  '3. Effect. Except as amended by this Amendment, the Agreement remains in full force and effect.',
])), 'CREATED', 'PDF_TEXT');
put(`${family}/SOW 1 - Data pipeline.docx`, toDocx(doc('STATEMENT OF WORK NO. 1', [
  'This Statement of Work is issued under the Master Services Agreement dated as of the 1st day of March, 2024 between Northwind Analytics, Inc. and Harbor Freight Logistics LLC, and is governed by it.',
  '1. Services. Supplier will build and operate a data pipeline loading Customer shipment records nightly into a reporting warehouse.',
  '2. Fees. Customer will pay a fixed fee of USD 48,000, invoiced in four equal quarterly installments.',
  '3. Term. This Statement of Work runs from April 1, 2024 to March 31, 2025.',
]), 'sow-1'), 'CREATED', 'WORD');
put('Old Drive/Northwind MSA 2019.pdf', await toPdf(doc('MASTER SERVICES AGREEMENT', [
  'This Master Services Agreement is entered into as of June 5, 2019 by and between Northwind Analytics, Inc. and Harbor Freight Logistics LLC.',
  '1. Scope. Supplier will provide analytics consulting as the parties agree in writing from time to time.',
  '2. Fees. Customer will pay Supplier at the hourly rates in Schedule A, monthly in arrears, within thirty days.',
  '3. Term. This Agreement continues for one year and then month to month until either party ends it on thirty days notice.',
  '4. Confidentiality. Each party will keep the other party information confidential for three years after this Agreement ends.',
  '5. Law. This Agreement is governed by the laws of the State of Delaware.',
])), 'CREATED', 'PDF_TEXT');
const groups = {
  merges: [{ files: [`${family}/MSA - Northwind (signed).pdf`, `${family}/MSA - Northwind (draft).docx`], executed: `${family}/MSA - Northwind (signed).pdf` }],
  links: [
    { child: `${family}/First Amendment to MSA.pdf`, parent: `${family}/MSA - Northwind (signed).pdf` },
    { child: `${family}/SOW 1 - Data pipeline.docx`, parent: `${family}/MSA - Northwind (signed).pdf` },
  ],
};
await browser.close();

// Files a drive accumulates that are not contracts, or cannot be read yet.
put('Legal/.DS_Store', Buffer.from([0, 0, 0, 1, 66, 117, 100, 49]), 'SKIPPED', 'OTHER');
put('Legal/Contracts/~$aster Agreement.docx', Buffer.from('lock owner'), 'SKIPPED', 'OTHER');
put('Thumbs.db', Buffer.from('thumbs'), 'SKIPPED', 'OTHER');
put('Legal/Templates/Old NDA.doc', Buffer.from('\xD0\xCF\x11\xE0 old word'), 'SKIPPED', 'OTHER');
put('Finance/budget.xlsx', Buffer.from('PK\x03\x04 spreadsheet'), 'SKIPPED', 'OTHER');
put('Marketing/logo.png', Buffer.from('\x89PNG\r\n'), 'SKIPPED', 'OTHER');
put('Legal/notes.txt', Buffer.from('call the landlord about the dock seals'), 'SKIPPED', 'OTHER');
put('Legal/Contracts/blank.pdf', Buffer.alloc(0), 'SKIPPED', 'OTHER');
put('Legal/Contracts/damaged.pdf', Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog'), 'SKIPPED', 'OTHER');

// A file the workspace already holds: a duplicate of the stored version, not a new contract.
if (storedPdf) put('Legal/Leases/Sublease Agreement (signed).pdf', fs.readFileSync(storedPdf), 'DUPLICATE', 'PDF_TEXT');

fs.writeFileSync(path.join(out, 'expected.json'), JSON.stringify(expected, null, 2));
fs.writeFileSync(path.join(out, 'expected-groups.json'), JSON.stringify(groups, null, 2));
const tally = Object.values(expected).reduce((t, e) => ({ ...t, [e.outcome]: (t[e.outcome] ?? 0) + 1 }), {});
console.log(JSON.stringify({ drive, files: Object.keys(expected).length, ...tally }));
