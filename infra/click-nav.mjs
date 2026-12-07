// usage: node infra/click-nav.mjs <nav item text> <out.png>   (TAB="Model activity" also clicks a page tab before the shot)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , navText, out] = process.argv;
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.goto('http://localhost:2020/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(1000);
// Items inside a collapsed folder are not visible: open the Contracts and Legal library folders first.
let target = page.getByText(navText, { exact: true }).locator('visible=true');
if (!(await target.count())) {
  for (const folder of ['Contracts', 'Legal library']) {
    const f = page.getByText(folder, { exact: true }).locator('visible=true').first();
    if (await f.count()) { await f.click(); await page.waitForTimeout(500); }
    target = page.getByText(navText, { exact: true }).locator('visible=true');
    if (await target.count()) break;
  }
}
await target.first().click();
await page.waitForTimeout(3500);
const tabText = process.env.TAB;
if (tabText) { await page.getByText(tabText, { exact: true }).locator('visible=true').last().click(); await page.waitForTimeout(3500); }
await page.screenshot({ path: out });
console.log(JSON.stringify({ url: page.url(), out, errors: errors.slice(0, 5), hasFrontComponentError: /FrontComponent error/i.test(await page.locator('body').innerText()) }, null, 1));
await browser.close();
