// Preview the task pane outside Word: configure settings, search, open a contract, screenshot at task-pane width.
import { chromium } from 'playwright';
import fs from 'node:fs';
const apiKey = fs.readFileSync('/Users/fbaig/Projects/twenty-clm/.twenty-local-api-key', 'utf8').trim();
const browser = await chromium.launch(); const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 360, height: 760 }, deviceScaleFactor: 2 });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
await page.goto('https://localhost:3100/taskpane.html', { waitUntil: 'domcontentloaded' });
await page.evaluate((key) => localStorage.setItem('twenty-clm-addin-settings', JSON.stringify({ baseUrl: 'http://localhost:2020', apiKey: key })), apiKey);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
await page.screenshot({ path: 'screenshots/14-addin-search.png' });
await page.getByText('Acme MSA (smoke test)').first().click();
await page.waitForTimeout(2500);
await page.screenshot({ path: 'screenshots/15-addin-versions.png' });
console.log(JSON.stringify({ text: (await page.locator('body').innerText()).slice(0, 500).replace(/\n+/g, ' | '), errors }, null, 1));
await browser.close();
