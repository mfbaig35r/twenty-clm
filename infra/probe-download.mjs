// Craft a config whose document.url points at our logging sink, open it, and read what OnlyOffice sent.
import { chromium } from 'playwright';
import { SignJWT } from 'jose';
import fs from 'node:fs';
const SECRET = 'clm-dev-onlyoffice-secret';
const config = {
  documentType: 'word', type: 'desktop', width: '100%', height: '100%',
  document: { fileType: 'docx', key: 'probe-' + Date.now(), title: 'probe.docx', url: 'http://host.docker.internal:9099/sample-msa.docx?X-Amz-Signature=abc&x=1', permissions: { edit: true, download: true, review: true, comment: true, print: true } },
  editorConfig: { callbackUrl: 'http://host.docker.internal:9099/callback', mode: 'edit', lang: 'en', user: { id: 'u', name: 'Probe' }, customization: { forcesave: true } },
};
config.token = await new SignJWT(config).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().sign(new TextEncoder().encode(SECRET));
const url = 'http://localhost:8080/web-apps/apps/clm/shell.html#' + Buffer.from(encodeURIComponent(JSON.stringify(config))).toString('base64');
fs.writeFileSync('/tmp/sink/requests.log', '');
const browser = await chromium.launch(); const page = await browser.newPage();
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(15000);
console.log('status:', await page.locator('#status').innerText().catch(() => ''), 'visible:', await page.locator('#status').isVisible().catch(() => null));
await browser.close();
console.log(fs.readFileSync('/tmp/sink/requests.log', 'utf8') || '(no requests reached the sink)');
