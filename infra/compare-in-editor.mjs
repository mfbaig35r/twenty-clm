// Open the standalone editor link, trigger our compare hook against the first other version, and screenshot the result.
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = fs.readFileSync(new URL('./.last-editor-url', import.meta.url), 'utf8').trim();
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
page.on('dialog', (d) => d.accept('1'));
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('status')?.style.display === 'none', null, { timeout: 90000 });
await page.waitForTimeout(4000);
const info = await page.evaluate(() => ({ shellHasHook: document.documentElement.outerHTML.includes('clmCompare'), finalUrl: location.pathname, candidates: window.clmCompare?.candidates?.map((c) => c.label), hasSetRequested: typeof window.editor?.setRequestedDocument, hasSetRevised: typeof window.editor?.setRevisedFile, events: Object.keys(window.editor?.config?.events ?? {}) }));
console.log(JSON.stringify(info));
const ok = await page.evaluate(() => window.clmCompare.compareWith(0));
// The editor warns that tracked changes count as accepted for the comparison; confirm it like a user would.
const yes = page.frameLocator('iframe').getByRole('button', { name: 'Yes' });
try { await yes.waitFor({ timeout: 15000 }); await yes.click(); } catch { console.log('no confirmation dialog appeared'); }
await page.waitForTimeout(15000);
await page.screenshot({ path: 'screenshots/42-editor-compare.png' });
const text = await page.frames().map((f) => f).length;
console.log(JSON.stringify({ compareCalled: ok, frames: text, errors: errors.slice(0, 4) }));
await browser.close();
