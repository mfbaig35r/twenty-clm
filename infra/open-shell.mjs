// Open the editor shell URL directly and report what OnlyOffice does.
import { chromium } from 'playwright';
const [, , url, out = 'screenshots/shell.png', waitMs = '25000'] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message.slice(0, 200)}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(Number(waitMs));
await page.screenshot({ path: out });
const status = await page.locator('#status').innerText().catch(() => '');
const statusVisible = await page.locator('#status').isVisible().catch(() => false);
const frames = page.frames().map((f) => f.url().slice(0, 100));
console.log(JSON.stringify({ status, statusVisible, frames, logs: logs.slice(0, 12) }, null, 1));
await browser.close();
