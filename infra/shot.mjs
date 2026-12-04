// Headless screenshot of a Twenty page on the local dev instance (seeded tim@apple.dev user).
// usage: node infra/shot.mjs <path> <out.png> [--full]
import { chromium } from 'playwright';
import fs from 'node:fs';

const [, , path = '/', out = 'infra/screenshots/shot.png', full] = process.argv;
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const shellReady = (page) =>
  page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  storageState: fs.existsSync(STATE) ? STATE : undefined,
});
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {});
if (page.url().includes('/welcome')) {
  await page.getByRole('button', { name: /continue/i }).first().click();
  const pw = page.locator('input[type="password"]').first();
  await pw.waitFor({ timeout: 10000 });
  await pw.fill('tim@apple.dev');
  await page.getByRole('button', { name: /^sign in$/i }).first().click();
  await shellReady(page);
  await page.waitForTimeout(1000);
  await context.storageState({ path: STATE });
} else {
  await shellReady(page);
}
await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
await shellReady(page);
await page.waitForTimeout(2500);
await page.screenshot({ path: out, fullPage: full === '--full' });
console.log(JSON.stringify({ url: page.url(), out, consoleErrors: errors.slice(0, 10) }, null, 1));
await browser.close();
