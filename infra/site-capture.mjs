// Screens and the walkthrough for the marketing page in site/, taken from the TEST instance (a neutral
// workspace name, dark theme), never from dev. Signs in as the seeded tim@apple.dev.
//   node infra/site-capture.mjs <contractId> [--video]
// Writes site/assets/screens/*.png (2x) and, with --video, site/assets/walkthrough.webm.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2021';
if (!BASE.includes(':2021') && !process.env.SITE_CAPTURE_ANY_URL)
  throw new Error(`refusing ${BASE}: capture runs against the test instance (:2021)`);
const [, , contractId] = process.argv;
if (!contractId) throw new Error('usage: node infra/site-capture.mjs <contractId> [--video]');
const OUT = new URL('../site/assets/', import.meta.url).pathname;
const STATE = new URL('./.pw-state-2021.json', import.meta.url).pathname;
fs.mkdirSync(path.join(OUT, 'screens'), { recursive: true });

const browser = await chromium.launch();
const shellReady = (page) =>
  page.waitForFunction(() => document.body.innerText.includes('Workspace'), null, { timeout: 30000 });

// Sign in once and keep the session.
{
  const context = await browser.newContext({ storageState: fs.existsSync(STATE) ? STATE : undefined });
  const page = await context.newPage();
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }).catch(() => {});
  if (page.url().includes('/welcome')) {
    await page.getByRole('button', { name: /continue/i }).first().click();
    const pw = page.locator('input[type="password"]').first();
    await pw.waitFor({ timeout: 10000 });
    await pw.fill('tim@apple.dev');
    await page.getByRole('button', { name: /^sign in$/i }).first().click();
  }
  await shellReady(page);
  await context.storageState({ path: STATE });
  await context.close();
}

const open = async (context) => {
  const page = await context.newPage();
  const settle = (ms = 3500) => page.waitForTimeout(ms);
  const nav = async (text) => {
    const t = page.getByText(text, { exact: true }).locator('visible=true');
    if (!(await t.count()))
      for (const folder of ['Contracts', 'Legal library']) {
        const el = page.getByText(folder, { exact: true }).locator('visible=true').first();
        if (await el.count()) { await el.click(); await page.waitForTimeout(400); }
      }
    await t.first().click();
    await settle();
  };
  // The last match is the record or page tab; the first is the sidebar entry of the same name.
  const tab = async (text) => { await page.getByText(text, { exact: true }).locator('visible=true').last().click(); await settle(4500); };
  const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'domcontentloaded' }); await shellReady(page); await settle(4000); };
  return { page, settle, nav, tab, go };
};

const contract = `/object/contract/${contractId}`;
const shots = [
  ['01-overview', async (s) => { await s.go('/'); await s.nav('Overview'); }],
  ['02-contracts', async (s) => { await s.go('/objects/contracts'); }],
  ['03-contract', async (s) => { await s.go(contract); }],
  ['04-clauses', async (s) => { await s.go(contract); await s.tab('Clauses'); }],
  ['05-review', async (s) => { await s.go(contract); await s.tab('Review'); }],
  ['06-obligations', async (s) => { await s.go(contract); await s.tab('Obligations'); }],
  ['07-history', async (s) => { await s.go(contract); await s.tab('History'); }],
  ['09-versions', async (s) => { await s.go(contract); await s.tab('Versions'); }],
  ['08-request', async (s) => { await s.go('/'); await s.nav('Request a contract'); }],
];

const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark', storageState: STATE });
const report = [];
for (const [name, steps] of shots) {
  const s = await open(context);
  const errors = [];
  s.page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  await steps(s);
  const file = path.join(OUT, 'screens', `${name}.png`);
  await s.page.screenshot({ path: file });
  report.push({ name, errors: errors.slice(0, 3), frontComponentError: /FrontComponent error/i.test(await s.page.locator('body').innerText()) });
  await s.page.close();
}
await context.close();

if (process.argv.includes('--video')) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'clm-site-video-'));
  const vc = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', storageState: STATE, recordVideo: { dir, size: { width: 1440, height: 900 } } });
  const s = await open(vc);
  const scroll = async (px) => { await s.page.mouse.wheel(0, px); await s.page.waitForTimeout(1500); };
  await s.go('/');
  await s.nav('Overview');
  await s.go('/objects/contracts'); await scroll(500);
  await s.go(contract);
  for (const t of ['Clauses', 'Review', 'Obligations', 'History']) { await s.tab(t); await scroll(500); await scroll(-500); }
  await s.settle(1500);
  await vc.close();
  const webm = fs.readdirSync(dir).find((f) => f.endsWith('.webm'));
  fs.copyFileSync(path.join(dir, webm), path.join(OUT, 'walkthrough.webm'));
  report.push({ video: path.join(OUT, 'walkthrough.webm') });
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
