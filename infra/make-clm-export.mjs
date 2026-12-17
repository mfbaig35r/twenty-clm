// Builds a synthetic export from another CLM to test `clm-migrate run --export` against: contracts.csv in a
// typical CLM layout and a files/ folder, with expected-export.json, the outcome each row and loose file should get.
//   node infra/make-clm-export.mjs <out folder> [--stored <pdf already stored in the workspace>]
// Every document carries a fresh marker, so none is a duplicate of an earlier run's file; the --stored file is the
// one row that should come back as a duplicate. Needs pandoc on PATH.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error('usage: node infra/make-clm-export.mjs <out folder> [--stored <pdf>]');
const storedPdf = args.includes('--stored') ? args[args.indexOf('--stored') + 1] : null;
const nonce = `Export copy ${Date.now().toString(36)}`;
const files = path.join(out, 'files');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'clm-export-'));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(files, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
const stamp = (html) => html.replace('</body>', `<p>${nonce}</p></body>`);
const pdf = async (rel, html) => {
  await page.setContent(stamp(html));
  const file = path.join(files, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, await page.pdf({ format: 'Letter', margin: { top: '1in', bottom: '1in', left: '1in', right: '1in' } }));
};
const docx = (rel, html) => {
  const src = path.join(tmp, `${path.basename(rel)}.html`);
  fs.writeFileSync(src, stamp(html));
  const file = path.join(files, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync('pandoc', [src, '-f', 'html', '-t', 'docx', '-o', file], { stdio: 'ignore' });
};
const doc = (title, body) => `<html><body><h1>${title}</h1>${body.map((p) => `<p>${p}</p>`).join('')}<p>By: /s/ Jane Roe</p><p>By: /s/ Sam Lee</p></body></html>`;
const sample = (name) => {
  const raw = fs.readFileSync(new URL(`./samples/edgar/${name}`, import.meta.url), 'latin1');
  return /\.html?$/i.test(name) ? raw : `<html><body><pre>${raw.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></body></html>`;
};
const edgar = fs.readdirSync(new URL('./samples/edgar/', import.meta.url)).sort();

await pdf('Northwind/MSA (executed).pdf', fs.readFileSync(new URL('../apps/twenty-clm/src/clauses/__tests__/fixtures/numbered-agreement.html', import.meta.url), 'utf8'));
docx('Northwind/SOW 1.docx', doc('STATEMENT OF WORK NO. 1', [
  'This Statement of Work is issued under the Master Services Agreement dated as of the 1st day of March, 2024 between Northwind Analytics, Inc. and Harbor Freight Logistics LLC.',
  '1. Services. Supplier will build a nightly data pipeline into a reporting warehouse.',
  '2. Fees. Customer will pay a fixed fee of USD 48,000 in four quarterly installments.',
]));
await pdf('Northwind/Amendment 1.pdf', doc('FIRST AMENDMENT TO MASTER SERVICES AGREEMENT', [
  'This First Amendment to the Master Services Agreement dated March 1, 2024 between Northwind Analytics, Inc. and Harbor Freight Logistics LLC is entered into as of September 1, 2024.',
  '1. Fees. Customer will pay each undisputed invoice within sixty (60) days of receipt.',
]));
await pdf('Legacy/Credit agreement 2012.pdf', sample(edgar.find((f) => f.startsWith('2012-03-21')) ?? edgar[0]));
await pdf('Legacy/Distributor agreement 2000.pdf', sample(edgar.find((f) => f.startsWith('2000-11-14')) ?? edgar[1]));
docx('Legacy/Loose 2013.docx', sample(edgar.find((f) => f.startsWith('2013-05-20')) ?? edgar[2]));
await browser.close();
fs.writeFileSync(path.join(files, '.DS_Store'), Buffer.from([0, 0, 0, 1, 66, 117, 100, 49]));
fs.writeFileSync(path.join(files, 'Legacy/notes.txt'), 'migrated from the old CLM in December');
if (storedPdf) fs.copyFileSync(storedPdf, path.join(files, 'Sublease Agreement (signed).pdf'));

const header = ['Contract ID', 'Contract Name', 'Counterparty', 'Contract Type', 'Status', 'Effective Date', 'Expiration Date', 'Total Contract Value', 'Currency', 'Notice Period', 'Auto Renew', 'Document', 'Business Owner'];
const rows = [
  ['CLM-001', 'Northwind MSA', 'Northwind Analytics, Inc.', 'Master Services Agreement', 'Executed', '03/01/2024', '02/28/2027', '$250,000', 'USD', '90 days', 'Yes', 'files/Northwind/MSA (executed).pdf', 'Jane Roe'],
  ['CLM-002', 'Northwind SOW 1', 'Northwind Analytics, Inc.', 'Statement of Work', 'Active', '2024-04-01', '2025-03-31', '48000', 'USD', '', 'No', 'files/Northwind/SOW 1.docx', 'Jane Roe'],
  ['CLM-003', 'Northwind Amendment 1', 'Northwind Analytics, Inc.', 'Amendment', 'Active', 'September 1, 2024', '', '', '', '', '', 'Northwind/Amendment 1.pdf', ''],
  ['CLM-004', 'Office Sublease', 'Vista Real Estate Development LLC', 'Lease', 'Active', '12/15/2021', '', '$3,517,500.00', 'USD', '', '', 'Sublease Agreement (signed).pdf', 'Sam Lee'],
  ['CLM-005', 'Credit facility', 'Silicon Valley Bank', 'Credit Agreement', 'Expired', '03/21/2012', '', '', '', '', '', 'files/Legacy/Credit agreement 2012.pdf', ''],
  ['CLM-006', 'Data Processing Addendum', 'Harbor Freight Logistics LLC', 'DPA', 'Draft', '', '', '', '', '', '', 'files/Northwind/DPA.docx', ''],
  ['CLM-007', 'Verbal services arrangement', 'Harbor Freight Logistics LLC', 'Other', 'Active', '2023-01-01', '', '', '', '', '', '', 'Sam Lee'],
  ['CLM-008', 'Distributor agreement', 'GE Fuel Cell Systems', 'Reseller', 'On hold', 'TBD', '13/40/2002', '1.200.000,00', '', 'quarterly', 'maybe', 'files/Legacy/Distributor agreement 2000.pdf', ''],
];
const csvCell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
fs.writeFileSync(path.join(out, 'contracts.csv'), [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n');

const expected = {
  'row 2 · Northwind MSA': { outcome: 'CREATED', reading: 'PDF_TEXT' },
  'row 3 · Northwind SOW 1': { outcome: 'CREATED', reading: 'WORD' },
  'row 4 · Northwind Amendment 1': { outcome: 'CREATED', reading: 'PDF_TEXT' },
  ...(storedPdf ? { 'row 5 · Office Sublease': { outcome: 'DUPLICATE', reading: 'PDF_TEXT' } } : {}),
  'row 6 · Credit facility': { outcome: 'CREATED', reading: 'PDF_TEXT' },
  'row 7 · Data Processing Addendum': { outcome: 'CREATED', reading: 'OTHER', reason: 'its file "files/Northwind/DPA.docx" is not in the folder' },
  'row 8 · Verbal services arrangement': { outcome: 'CREATED', reading: 'OTHER', reason: 'no document in the export' },
  'row 9 · Distributor agreement': { outcome: 'CREATED', reading: 'PDF_TEXT', problems: 6 },
  'Legacy/Loose 2013.docx': { outcome: 'CREATED', reading: 'WORD' },
  '.DS_Store': { outcome: 'SKIPPED', reading: 'OTHER' },
  'Legacy/notes.txt': { outcome: 'SKIPPED', reading: 'OTHER' },
};
fs.writeFileSync(path.join(out, 'expected-export.json'), JSON.stringify(expected, null, 2));
console.log(JSON.stringify({ out, rows: rows.length, files: fs.readdirSync(files, { recursive: true }).filter((f) => fs.statSync(path.join(files, f)).isFile()).length }));
