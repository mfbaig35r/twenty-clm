// Open a contract in Twenty's record side panel (click the row title) and screenshot each CLM tab there.
import { chromium } from 'playwright';
import fs from 'node:fs';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage(); const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.goto('http://localhost:2020/objects/contracts', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.getByText('Mutual NDA · Initech Analytics', { exact: true }).first().click();
await page.waitForTimeout(3000);
const out = {};
for (const tab of ['Versions', 'Editor']) {
  await page.getByText(tab, { exact: true }).locator('visible=true').last().click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `screenshots/39-side-${tab.toLowerCase()}.png` });
}
// Approvals sits under "+N More" in the narrow tab bar
const more = page.getByText(/More/).locator('visible=true').last();
if (await more.count()) { await more.click(); await page.waitForTimeout(800); await page.getByText('Approvals', { exact: true }).locator('visible=true').last().click(); await page.waitForTimeout(2500); await page.screenshot({ path: 'screenshots/39-side-approvals.png' }); }
const text = await page.locator('body').innerText();
console.log(JSON.stringify({ errors, hasFrontComponentError: /FrontComponent error/i.test(text) }, null, 1));
await browser.close();
