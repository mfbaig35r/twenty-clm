// NDA self-service and inbound-email intake, end to end on the dev workspace.
import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import { execSync } from 'node:child_process';
const BASE = 'http://localhost:2020'; const KEY = fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rest = async (m, p, b) => { const r = await fetch(`${BASE}${p}`, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.json().catch(() => null)]; };
const route = (p, b) => rest('POST', `/s/${p}`, b);
const admin = execSync('python3 /Users/fbaig/Projects/twenty-clm/infra/local-api-key.py --access-token').toString().trim();
const meta = async (q) => (await (await fetch(`${BASE}/metadata`, { method: 'POST', headers: { authorization: `Bearer ${admin}`, 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) })).json()).data;

// 1. an active NDA template with a file
let [, t] = await rest('GET', '/rest/templates?filter=name[eq]:"Standard NDA"&limit=1');
let template = t?.data?.templates?.[0];
if (!template) {
  template = (await rest('POST', '/rest/templates', { name: 'Standard NDA', contractType: 'NDA', isActive: true, description: 'House mutual NDA' }))[1].data.createTemplate;
  const [, up] = await route('templates/sign-upload', { templateId: template.id, fileName: 'template-nda.docx' });
  await fetch(up.uploadUrl, { method: 'PUT', body: fs.readFileSync(new URL('./samples/template-msa.docx', import.meta.url)), headers: { 'content-type': DOCX } });
  console.log('template attach', (await route('templates/attach', { templateId: template.id, storageKey: up.storageKey, fileName: 'template-nda.docx' }))[0]);
} else console.log('template exists');

// 2. a cheap NDA request and an expensive one
const mk = async (name, value) => (await rest('GET', `/rest/contracts?filter=name[eq]:"${name}"&limit=1`))[1]?.data?.contracts?.[0]?.id ?? (await rest('POST', '/rest/contracts', { name, contractType: 'NDA', status: 'REQUESTED', value: { amountMicros: value * 1_000_000, currencyCode: 'GBP' }, summary: 'self-service test' }))[1].data.createContract.id;
const cheap = await mk('NDA · Initech data pilot (self-service test)', 5000);
const dear = await mk('NDA · Big deal (self-service test)', 50000);
await sleep(15000);
for (const [label, id] of [['cheap', cheap], ['dear', dear]]) {
  const [, c] = await rest('GET', `/rest/contracts/${id}`);
  const [, v] = await rest('GET', `/rest/documentVersions?filter=contractId[eq]:"${id}"`);
  const [, a] = await rest('GET', `/rest/approvals?filter=contractId[eq]:"${id}"`);
  console.log(label, '→ status', c.data.contract.status, '| versions', v.data.documentVersions.length, '| approvals', a.data.approvals.length);
}
console.log('route refuses non-eligible explicitly:', JSON.stringify((await route('nda/self-service', { contractId: dear }))[1]));

// 3. inbound email through the public server route
const secret = 'clm-dev-intake-secret';
await meta(`mutation { updateOneApplicationVariable(applicationId: "eda1cc54-89b0-4490-a486-81ccdeba3213", key: "INTAKE_WEBHOOK_SECRET", value: "${secret}") }`);
await sleep(1500);
const ws = (await meta('{ currentWorkspace { id } }')).currentWorkspace.id;
// The URL carries the application *registration* id (not the installed application id) and the resolver's universal identifier.
const reg = (await meta('{ findManyApplications { universalIdentifier applicationRegistrationId } }')).findManyApplications.find((a) => a.universalIdentifier === '58489a33-178c-4ca0-b8dc-2b3634545414').applicationRegistrationId;
const url = `${BASE}/webhooks/server/${reg}/369f82b5-030d-405b-966f-6ecab4bc120b?workspaceId=${ws}`;
const body = JSON.stringify({ from: 'Priya Shah <priya@housecallpro.com>', subject: 'Fwd: NDA for the field-ops data pilot', text: 'Hi legal, we need a mutual NDA with Housecall Pro before Friday. Standard terms are fine.\n\nThanks, Priya' });
const sig = createHmac('sha256', secret).update(body).digest('hex');
const bad = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-clm-signature': 'deadbeef' }, body });
console.log('bad signature →', bad.status, (await bad.text()).slice(0, 120));
const ok = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-clm-signature': sig }, body });
console.log('signed →', ok.status, (await ok.text()).slice(0, 120));
await sleep(15000);
const [, found] = await rest('GET', '/rest/contracts?filter=name[eq]:"NDA for the field-ops data pilot"&limit=1');
const c = found.data.contracts[0];
if (c) {
  const [, ev] = await rest('GET', `/rest/documentEvents?filter=contractId[eq]:"${c.id}"&order_by=sequence[AscNullsLast]`);
  console.log('email request →', c.status, c.contractType, '| counterparty', c.counterpartyId ? 'matched' : 'none', '| owner', c.ownerId ? 'routed' : 'none', '| events', ev.data.documentEvents.map((e) => e.eventType).join(', '));
  console.log('summary:', c.summary.slice(0, 90).replace(/\n/g, ' '));
} else console.log('email request not found');
