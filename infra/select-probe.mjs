// Open the template picker in the side panel and on the full record page; report where the popup lands.
import { chromium } from 'playwright';
import fs from 'node:fs';
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const browser = await chromium.launch(); const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage();
const probe = async (label) => {
  const trigger = page.getByRole('combobox', { name: /template/i }).locator('visible=true').first();
  const tb = await trigger.boundingBox();
  await trigger.click(); await page.waitForTimeout(800);
  const info = await page.evaluate(() => {
    const el = document.querySelector('[role="listbox"]');
    if (!el) return null;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const pos = el.parentElement; const pr = pos?.getBoundingClientRect(); const pcs = pos ? getComputedStyle(pos) : null;
    const chain = []; let n = el; while (n && n !== document.body) { chain.push(`${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''} pos=${getComputedStyle(n).position} w=${Math.round(n.getBoundingClientRect().width)}`); n = n.parentElement; }
    return { popup: { x: r.x, y: r.y, w: r.width, h: r.height, position: cs.position, transform: cs.transform }, positioner: pr && { x: pr.x, y: pr.y, w: pr.width, transform: pcs.transform, top: pcs.top, left: pcs.left }, chain: chain.slice(0, 8) };
  });
  console.log(label, JSON.stringify({ trigger: tb, ...info }, null, 1));
  await page.screenshot({ path: `screenshots/40-select-${label}.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
};
await page.goto('http://localhost:2020/objects/contracts', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.getByText('Mutual NDA · Initech Analytics', { exact: true }).first().click();
await page.waitForTimeout(2500);
await page.getByText('Versions', { exact: true }).locator('visible=true').last().click();
await page.waitForTimeout(2500);
await probe('side');
await browser.close();
