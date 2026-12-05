import { chromium } from 'playwright';
import fs from 'node:fs';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage();
await page.goto('http://localhost:2020/object/contract/e04c0a90-dc74-4a40-a3a9-1e84739c3c90', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(2000);
await page.getByText('Versions', { exact: true }).locator('visible=true').last().click();
await page.waitForTimeout(2500);
const trigger = page.getByRole('combobox', { name: /template/i }).locator('visible=true').first();
await trigger.click(); await page.waitForTimeout(800);
const info = await page.evaluate(() => {
  const el = document.querySelector('[role="listbox"]'); const pos = el.parentElement; const out = [];
  let n = pos; while (n && n !== document.documentElement) { const cs = getComputedStyle(n); const b = n.getBoundingClientRect(); out.push({ tag: n.tagName.toLowerCase(), id: n.id || undefined, cls: (n.className || '').toString().slice(0, 40), position: cs.position, transform: cs.transform, contain: cs.contain, willChange: cs.willChange, filter: cs.filter, x: Math.round(b.x), w: Math.round(b.width), offsetParent: n.offsetParent ? n.offsetParent.tagName.toLowerCase() + '.' + (n.offsetParent.className || '').toString().slice(0, 20) : null }); n = n.parentElement; }
  return { positionerStyle: pos.getAttribute('style'), chain: out.slice(0, 9) };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
