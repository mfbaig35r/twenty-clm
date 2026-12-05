// usage: node shot-url.mjs <path> <out.png>  (e.g. /objects/documentEvents screenshots/41-audit-log.png)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , path, out] = process.argv;
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
await page.goto(`http://localhost:2020${path}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: out });
console.log(JSON.stringify({ url: page.url(), errors: errors.slice(0, 3) }));
await browser.close();
