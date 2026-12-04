// S2 round trip: open a version in OnlyOffice (standalone shell), type into it, force-save, and check the new version's docx.
import { chromium } from 'playwright';
import { SignJWT } from 'jose';
import AdmZip from 'adm-zip';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const versionId = process.argv[2];
const EDIT = ' EDITED IN THE BROWSER EDITOR';
const SECRET = 'clm-dev-onlyoffice-secret';
const accessToken = execSync('python3 /Users/fbaig/Projects/twenty-clm/infra/local-api-key.py --access-token').toString().trim();
const apiKey = fs.readFileSync('/Users/fbaig/Projects/twenty-clm/.twenty-local-api-key', 'utf8').trim();

const session = await (await fetch('http://localhost:2020/s/editor/session', { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ documentVersionId: versionId }) })).json();
console.log('session:', { documentKey: session.documentKey, urlLength: session.standaloneUrl?.length });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 160)); });
await page.goto(session.standaloneUrl, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => getComputedStyle(document.getElementById('status')).display === 'none', null, { timeout: 60000 }).catch(() => console.log('onAppReady not seen within 60s'));
await page.waitForTimeout(4000);
const editorFrame = page.frames().find((f) => f.url().includes('documenteditor'));
console.log('editor frame:', editorFrame?.url().slice(0, 80), 'status:', await page.locator('#status').innerText().catch(() => ''));
await page.screenshot({ path: 'screenshots/10-editor-loaded.png' });
if (editorFrame) {
  const box = await editorFrame.locator('#editor_sdk').boundingBox().catch(() => null);
  const target = box ? { x: box.x + box.width / 2, y: box.y + box.height * 0.35 } : { x: 700, y: 400 };
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(800);
  await page.keyboard.press('End');
  await page.keyboard.type(EDIT, { delay: 25 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'screenshots/11-editor-typed.png' });
}
// force save through the command service (what a "Save" button or an integration would do)
const token = await new SignJWT({ c: 'forcesave', key: session.documentKey }).setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(SECRET));
const cmd = await (await fetch('http://localhost:8080/coauthoring/CommandService.ashx', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ c: 'forcesave', key: session.documentKey, token }) })).json();
console.log('forcesave:', cmd);
await page.waitForTimeout(12000);
await browser.close();

const versions = (await (await fetch('http://localhost:2020/rest/documentVersions?limit=20', { headers: { authorization: `Bearer ${apiKey}` } })).json()).data.documentVersions;
const newest = versions.sort((a, b) => b.versionNumber - a.versionNumber)[0];
console.log('newest version:', { n: newest.versionNumber, name: newest.name, surface: newest.authoringSurface, size: newest.sizeBytes, sha: newest.sha256.slice(0, 12), note: newest.note });
const s3 = new S3Client({ region: 'us-east-1', endpoint: 'http://localhost:9000', forcePathStyle: true, credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' } });
const obj = await s3.send(new GetObjectCommand({ Bucket: 'clm-versions', Key: newest.storageKey }));
const bytes = Buffer.from(await obj.Body.transformToByteArray());
const zip = new AdmZip(bytes);
const xml = zip.readAsText('word/document.xml');
console.log('docx check:', { bytes: bytes.length, isZip: bytes[0] === 0x50 && bytes[1] === 0x4b, hasEditText: xml.includes(EDIT.trim()), hasTrackedInsert: /<w:ins\b/.test(xml), originalTextKept: xml.includes('MASTER SERVICES AGREEMENT') });
console.log('console errors:', logs.slice(0, 5));
