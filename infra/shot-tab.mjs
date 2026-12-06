// Screenshot a record page with one of its tabs open: node infra/shot-tab.mjs /object/contract/<id> Clauses out.png [--narrow]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , path, tab, out] = process.argv;
const narrow = process.argv.includes('--narrow');
const width = Number(process.argv.find((a) => a.startsWith('--width='))?.slice(8) ?? (narrow ? 900 : 1440));
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.goto(`http://localhost:2020${path}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(2500);
const tabEl = page.getByText(tab, { exact: true }).locator('visible=true').first();
if (!(await tabEl.count())) { const more = page.getByText('More', { exact: true }).locator('visible=true').first(); if (await more.count()) { await more.click(); await page.waitForTimeout(500); } }
await page.getByText(tab, { exact: true }).locator('visible=true').last().click(); // the last match is the record tab, the first the sidebar
await page.waitForTimeout(4500);
await page.screenshot({ path: out });
console.log(JSON.stringify({ url: page.url(), out, errors: errors.slice(0, 5), hasFrontComponentError: /FrontComponent error/i.test(await page.locator('body').innerText()) }));
await browser.close();
