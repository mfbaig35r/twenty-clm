// S4 fidelity harness v0. For every .docx in a folder: count the redlining features, push the file through the
// upload path (what the Word add-in does), the counterparty export, and optionally the browser editor, then
// diff the counts. Add-in and export paths gate; the browser path is measured and reported.
// usage: node --experimental-strip-types infra/fidelity-harness.mjs [folder=infra/samples] [--browser]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { countOoxmlFeatures, diffGatedFeatures } from '../apps/twenty-clm/src/utils/count-ooxml-features.util.ts';

const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith('--')) ?? path.join(here, 'samples');
const BROWSER = args.includes('--browser');
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(path.join(here, '..', '.twenty-local-api-key'), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rest = async (method, p, body) => {
  for (let attempt = 0; ; attempt += 1) {
    const r = await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 && attempt < 6) { await sleep(3000 * (attempt + 1)); continue; }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j).slice(0, 160)}`);
    return j;
  }
};
const route = (p, b) => rest('POST', `/s/${p}`, b);
const download = async (documentVersionId) => { const { downloadUrl } = await route('storage/sign-download', { documentVersionId }); return Buffer.from(await (await fetch(downloadUrl)).arrayBuffer()); };

// One contract holds every harness version, so the demo data stays clean.
const CONTRACT_NAME = 'Fidelity harness';
let contract = (await rest('GET', `/rest/contracts?limit=1&filter=name[eq]:"${CONTRACT_NAME}"`)).data.contracts[0];
if (!contract) contract = (await rest('POST', '/rest/contracts', { name: CONTRACT_NAME, contractType: 'OTHER', status: 'DRAFT', summary: 'Holds the fidelity harness round trips. Safe to ignore.' })).data.createContract;

const uploadAsVersion = async (bytes, fileName, note) => {
  const { uploadUrl, storageKey } = await route('storage/sign-upload', { contractId: contract.id, fileName, contentType: DOCX });
  await fetch(uploadUrl, { method: 'PUT', body: bytes, headers: { 'content-type': DOCX } });
  return route('versions/create', { contractId: contract.id, storageKey, fileName, contentType: DOCX, source: 'INTERNAL', authoringSurface: 'WORD_ADDIN', note });
};

const browserRoundTrip = async (documentVersionId) => {
  const { chromium } = await import('playwright');
  const { SignJWT } = createRequire(path.join(here, '..', 'apps', 'twenty-clm', 'package.json'))('jose');
  const accessToken = execSync(`python3 ${path.join(here, 'local-api-key.py')} --access-token`).toString().trim();
  const session = await (await fetch(`${BASE}/s/editor/session`, { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ documentVersionId }) })).json();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(session.standaloneUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => getComputedStyle(document.getElementById('status')).display === 'none', null, { timeout: 90000 });
  await page.waitForTimeout(4000);
  // One tracked insertion at the end of the document, so the save has something to write.
  const frame = page.frames().find((f) => f.url().includes('documenteditor'));
  const box = await frame?.locator('#editor_sdk').boundingBox().catch(() => null);
  await page.mouse.click(box ? box.x + box.width / 2 : 700, box ? box.y + box.height * 0.35 : 400);
  await page.waitForTimeout(600);
  await page.keyboard.press('Control+End');
  await page.keyboard.type('.', { delay: 30 });
  await page.waitForTimeout(2500);
  const secret = process.env.ONLYOFFICE_JWT_SECRET ?? 'clm-dev-onlyoffice-secret';
  const token = await new SignJWT({ c: 'forcesave', key: session.documentKey }).setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(secret));
  const cmd = await (await fetch(`${process.env.ONLYOFFICE_PUBLIC_URL ?? 'http://localhost:8080'}/coauthoring/CommandService.ashx`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ c: 'forcesave', key: session.documentKey, token }) })).json();
  await page.waitForTimeout(12000);
  await browser.close();
  const versions = (await rest('GET', `/rest/documentVersions?limit=50&filter=contractId[eq]:"${contract.id}"`)).data.documentVersions;
  const newest = versions.sort((a, b) => b.versionNumber - a.versionNumber)[0];
  return { forcesave: cmd?.error, newest: newest?.authoringSurface === 'BROWSER_EDITOR' ? newest : null };
};

const files = fs.readdirSync(folder).filter((f) => f.toLowerCase().endsWith('.docx')).sort();
const report = { ranAt: new Date().toISOString(), folder, browser: BROWSER, files: [] };
for (const file of files) {
  const original = fs.readFileSync(path.join(folder, file));
  const before = countOoxmlFeatures(original);
  const entry = { file, before, paths: {} };

  const uploaded = await uploadAsVersion(original, file, 'fidelity harness: upload path');
  const back = await download(uploaded.id);
  const afterUpload = countOoxmlFeatures(back);
  entry.paths.addIn = { bytesIdentical: sha(back) === sha(original), deltas: diffGatedFeatures(before, afterUpload) };
  entry.paths.addIn.pass = entry.paths.addIn.bytesIdentical && entry.paths.addIn.deltas.length === 0;

  const exported = await route('versions/export-external', { documentVersionId: uploaded.id });
  const afterExport = countOoxmlFeatures(await download(exported.documentVersionId));
  entry.paths.export = { commentsRemoved: exported.removed.length, deltas: diffGatedFeatures(before, afterExport, ['comments']) };
  entry.paths.export.pass = entry.paths.export.deltas.length === 0 && afterExport.comments === before.comments - exported.removed.length && afterExport.customXmlParts === 0;

  if (BROWSER) {
    try {
      const { forcesave, newest } = await browserRoundTrip(uploaded.id);
      if (newest) {
        const afterBrowser = countOoxmlFeatures(await download(newest.id));
        // The round trip adds exactly one tracked insertion; everything else should match.
        const expected = { ...before, insertions: before.insertions + 1, revisions: before.revisions + 1 };
        entry.paths.browser = { measured: true, forcesave, deltas: diffGatedFeatures(expected, afterBrowser), counts: afterBrowser };
      } else entry.paths.browser = { measured: false, forcesave, reason: 'no browser-editor version appeared after force save' };
    } catch (error) {
      entry.paths.browser = { measured: false, reason: error.message.slice(0, 160) };
    }
  }
  report.files.push(entry);
  const b = entry.paths.browser;
  console.log(`${entry.paths.addIn.pass ? 'PASS' : 'FAIL'} add-in | ${entry.paths.export.pass ? 'PASS' : 'FAIL'} export | ${b ? (b.measured ? `browser deltas ${b.deltas.length}` : `browser not measured: ${b.reason}`) : 'browser skipped'} | ${file} (rev ${before.revisions}, comments ${before.comments}, numbering ${before.numberingAbstracts}/${before.numberingInstances}, sections ${before.sections}, tables ${before.tables})`);
  for (const [p, r] of Object.entries(entry.paths)) if (r.deltas?.length) console.log(`   ${p}: ${r.deltas.map((d) => `${d.feature} ${d.before}→${d.after}`).join(', ')}`);
}
fs.writeFileSync(path.join(here, 'fidelity-report.json'), JSON.stringify(report, null, 2));
const failed = report.files.filter((f) => !f.paths.addIn.pass || !f.paths.export.pass).length;
console.log(`\n${report.files.length} file(s), ${failed} gated failure(s). Report: infra/fidelity-report.json`);
process.exit(failed ? 1 : 0);
