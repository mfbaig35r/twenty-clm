import { chromium } from 'playwright';
import fs from 'node:fs';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
await page.goto('http://localhost:2020/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
const requestItem = page.getByText('Request a contract', { exact: true }).locator('visible=true');
if (!(await requestItem.count())) { await page.getByText('Contracts', { exact: true }).locator('visible=true').first().click(); await page.waitForTimeout(600); }
await requestItem.first().click();
await page.waitForTimeout(4000);
await page.screenshot({ path: 'screenshots/28-form-datefield.png' });
await page.getByRole('button', { name: 'Needed from' }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: 'screenshots/29-datepicker-open.png' });
const dayButtons = page.getByRole('gridcell').locator('visible=true');
const count = await dayButtons.count();
if (count) { await dayButtons.nth(Math.min(16, count - 1)).click(); await page.waitForTimeout(1200); }
await page.screenshot({ path: 'screenshots/30-datepicker-picked.png' });
console.log(JSON.stringify({ dayCells: count, neededFromLabel: await page.getByRole('button', { name: 'Needed from' }).innerText().catch(() => '?'), errors, hasFrontComponentError: /FrontComponent error/i.test(await page.locator('body').innerText()) }, null, 1));
await browser.close();
