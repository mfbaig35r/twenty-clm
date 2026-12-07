// Records a short silent tour of the dev workspace as a .webm: overview, a contract and its tabs, Metrics > Model
// activity, Counterparties. usage: node infra/walkthrough-video.mjs <contractId> <out.webm>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const [, , contractId, out] = process.argv;
const STATE = new URL('./.pw-state.json', import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'clm-video-'));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir, size: { width: 1440, height: 900 } }, storageState: fs.existsSync(STATE) ? STATE : undefined });
const page = await context.newPage();
const settle = (ms = 3500) => page.waitForTimeout(ms);
const nav = async (text) => { const t = page.getByText(text, { exact: true }).locator('visible=true'); if (!(await t.count())) { for (const f of ['Contracts', 'Legal library']) { const el = page.getByText(f, { exact: true }).locator('visible=true').first(); if (await el.count()) { await el.click(); await page.waitForTimeout(400); } } } await t.first().click(); await settle(); };
const tab = async (text) => { await page.getByText(text, { exact: true }).locator('visible=true').last().click(); await settle(); };
const scroll = async (px) => { await page.mouse.wheel(0, px); await page.waitForTimeout(1500); };
await page.goto('http://localhost:2020/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });
await settle(2000);
await nav('Overview');
await nav('Contracts'); await scroll(600);
await page.goto(`http://localhost:2020/object/contract/${contractId}`, { waitUntil: 'domcontentloaded' }); await settle(4500);
for (const t of ['Clauses', 'Review', 'Obligations', 'Versions', 'History']) { await tab(t); await scroll(500); await scroll(-500); }
await nav('Metrics'); await tab('Model activity'); await scroll(500);
await nav('Counterparties'); await scroll(700);
await settle(2000);
await context.close(); await browser.close();
const file = fs.readdirSync(dir).find((f) => f.endsWith('.webm'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.copyFileSync(path.join(dir, file), out);
console.log(JSON.stringify({ out, bytes: fs.statSync(out).size }));
