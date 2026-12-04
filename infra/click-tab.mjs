// Open a contract record, click a tab by name, optionally upload a file through the Versions panel, screenshot.
// usage: node infra/click-tab.mjs <recordPath> <tabName> <out.png> [--upload <file>]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [, , path, tabName, out, flag, uploadPath] = process.argv;
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(1500);
if (tabName !== '-') await page.getByText(tabName, { exact: true }).locator('visible=true').last().click();
await page.waitForTimeout(3000);
const requests = [];
page.on('request', (r) => { if (/\/s\/|:9000/.test(r.url())) requests.push(`${r.method()} ${r.url().slice(0, 90)}`); });
page.on('response', (r) => { if (/\/s\/|:9000/.test(r.url())) requests.push(`  -> ${r.status()} ${r.url().slice(0, 60)}`); });
if (flag === '--upload' && uploadPath) {
  // Real user path: the button calls input.click() inside the sandbox, which opens the native chooser.
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.getByRole('button', { name: 'Upload new version' }).click(),
  ]);
  await chooser.setFiles(uploadPath);
  await page.waitForTimeout(8000);
}
await page.screenshot({ path: out });
const text = await page.locator('body').innerText();
console.log(JSON.stringify({ url: page.url(), out, consoleErrors: errors.slice(0, 8), hasFrontComponentError: /FrontComponent error/i.test(text), requests }, null, 1));
await browser.close();
