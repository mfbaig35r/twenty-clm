// Does a target=_blank link inside a front component escape the sandbox? Sign a download, click "Open file", inspect the new page's origin.
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = 'http://localhost:2020'; const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage();
await page.goto(BASE + '/object/contract/3247fa3e-5ee8-4ce6-956d-5202bc687eb5', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(2000);
await page.getByRole('button', { name: 'Download' }).first().click();
await page.waitForTimeout(3000);
const [popup] = await Promise.all([context.waitForEvent('page', { timeout: 10000 }), page.getByRole('link', { name: 'Open file' }).first().click()]);
await popup.waitForLoadState('domcontentloaded').catch(() => {});
await popup.waitForTimeout(1500);
console.log(JSON.stringify({ popupUrl: popup.url().slice(0, 80), popupOrigin: await popup.evaluate(() => window.origin).catch((e) => 'eval failed: ' + e.message), sandboxedIframeAttr: await page.locator('iframe').evaluateAll((els) => els.map((e) => e.getAttribute('sandbox'))) }, null, 1));
await browser.close();
