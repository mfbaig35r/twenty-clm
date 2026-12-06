// Demo data for a design-partner walkthrough: contracts in every stage, versions, approvals,
// a template, routing rules and the obligations the daily sweep raises. Idempotent by contract name.
// usage: node infra/seed-demo.mjs   (env TWENTY_URL, TWENTY_API_KEY override the local defaults)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.TWENTY_URL ?? 'http://localhost:2020').replace(/\/$/, '');
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(path.join(here, '..', '.twenty-local-api-key'), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const rest = async (method, p, body) => { const r = await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(`${method} ${p}: ${JSON.stringify(j).slice(0, 200)}`); return j; };
const route = (p, body) => rest('POST', `/s/${p}`, body);
const iso = (daysFromNow) => new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10);
const money = (gbp) => ({ amountMicros: gbp * 1_000_000, currencyCode: 'GBP' });

const companies = (await rest('GET', '/rest/companies?limit=30')).data.companies;
const members = (await rest('GET', '/rest/workspaceMembers?limit=20')).data.workspaceMembers;
const byEmail = (e) => members.find((m) => m.userEmail === e)?.id ?? members[0].id;
const company = (i) => companies[i % companies.length];
const owners = [byEmail('tim@apple.dev'), byEmail('jony.ive@apple.dev'), byEmail('phil.schiler@apple.dev')];

// --- template -------------------------------------------------------------------------------
const templates = (await rest('GET', '/rest/templates?limit=20')).data.templates;
let template = templates.find((t) => t.name === 'Standard MSA');
if (!template) {
  template = (await rest('POST', '/rest/templates', { name: 'Standard MSA', contractType: 'MSA', isActive: true, description: 'House MSA with placeholders' })).data.createTemplate;
  const { uploadUrl, storageKey } = await route('templates/sign-upload', { templateId: template.id, fileName: 'template-msa.docx' });
  await fetch(uploadUrl, { method: 'PUT', body: fs.readFileSync(path.join(here, 'samples/template-msa.docx')), headers: { 'content-type': DOCX } });
  await route('templates/attach', { templateId: template.id, storageKey, fileName: 'template-msa.docx' });
  console.log('template created');
} else console.log('template exists');

// --- routing rules -----------------------------------------------------------------------
const rules = (await rest('GET', '/rest/routingRules?limit=20')).data.routingRules;
for (const rule of [
  { name: 'NDAs go to Jony', contractType: 'NDA', priority: 10, assigneeId: owners[1] },
  { name: 'Big-ticket deals go to Tim', contractType: 'ANY', minValue: 100000, priority: 20, assigneeId: owners[0] },
  { name: 'Everything else goes to Phil', contractType: 'ANY', priority: 90, assigneeId: owners[2] },
]) {
  if (!rules.find((r) => r.name === rule.name)) { await rest('POST', '/rest/routingRules', { ...rule, isActive: true }); console.log('rule', rule.name); }
}

// --- contracts across the lifecycle -------------------------------------------------------
const plan = [
  { name: 'Master services agreement · Housecall Pro', contractType: 'MSA', status: 'ACTIVE', value: 125000, effective: -300, end: 430, notice: 90, autoRenew: true, versions: 2, law: 'England and Wales' },
  { name: 'SaaS subscription · Greenhouse Software', contractType: 'SAAS', status: 'ACTIVE', value: 48000, effective: -200, end: 75, notice: 30, autoRenew: true, versions: 1 },
  { name: 'Data processing addendum · Housecall Pro', contractType: 'OTHER', status: 'ACTIVE', value: 0, effective: -90, end: 640, notice: 60, autoRenew: false, versions: 1 },
  { name: 'Mutual NDA · Initech Analytics', contractType: 'NDA', status: 'SIGNED', value: 0, effective: -10, end: 720, notice: 0, autoRenew: false, versions: 1 },
  { name: 'Statement of work · Platform migration phase 2', contractType: 'SOW', status: 'OUT_FOR_SIGNATURE', value: 240000, effective: 14, end: 380, notice: 0, autoRenew: false, versions: 3 },
  { name: 'Vendor agreement · Umbrella Logistics', contractType: 'VENDOR', status: 'PENDING_APPROVAL', value: 310000, effective: 30, end: 760, notice: 90, autoRenew: true, versions: 2, approvals: [{ approver: 0, decision: 'APPROVED' }, { approver: 1 }] },
  { name: 'Office lease · 4th floor, Shoreditch', contractType: 'LEASE', status: 'IN_NEGOTIATION', value: 420000, effective: 60, end: 1885, notice: 180, autoRenew: false, versions: 4 },
  { name: 'Software licence · Design tooling', contractType: 'LICENSE', status: 'DRAFT', value: 18000, effective: 20, end: 385, notice: 30, autoRenew: true, versions: 1 },
  { name: 'Employment agreement · Head of Partnerships', contractType: 'EMPLOYMENT', status: 'REQUESTED', value: 0, effective: 45, end: null, notice: 90, autoRenew: false, versions: 0 },
  { name: 'NDA · Globex procurement pilot', contractType: 'NDA', status: 'REQUESTED', value: 0, effective: 7, end: 372, notice: 0, autoRenew: false, versions: 0 },
  { name: 'Hosting agreement · Expired pilot', contractType: 'SAAS', status: 'EXPIRED', value: 9000, effective: -400, end: -35, notice: 30, autoRenew: false, versions: 1 },
  { name: 'Consultancy framework · Terminated 2026', contractType: 'MSA', status: 'TERMINATED', value: 60000, effective: -500, end: -60, notice: 60, autoRenew: false, versions: 2 },
];
// Look each name up directly: a listing capped at a page misses records once the workspace grows.
const existsByName = async (name) => ((await rest('GET', `/rest/contracts?limit=1&filter=name[eq]:${JSON.stringify(name)}`)).data.contracts ?? []).length > 0;
const sample = fs.readFileSync(path.join(here, 'samples/sample-msa.docx'));
let created = 0;
for (const [i, c] of plan.entries()) {
  if (await existsByName(c.name)) continue;
  const rec = (await rest('POST', '/rest/contracts', {
    name: c.name, contractType: c.contractType, status: 'REQUESTED', counterpartyId: company(i).id, ownerId: owners[i % owners.length],
    value: c.value ? money(c.value) : undefined, effectiveDate: iso(c.effective), endDate: c.end === null ? undefined : iso(c.end),
    noticePeriodDays: c.notice || undefined, autoRenew: c.autoRenew, governingLaw: c.law ?? 'England and Wales',
    summary: `${c.contractType} with ${company(i).name}. Seeded demo record.`,
  })).data.createContract;
  for (let v = 1; v <= c.versions; v += 1) {
    const fileName = `${c.name.split(' · ')[0]}.docx`;
    const { uploadUrl, storageKey } = await route('storage/sign-upload', { contractId: rec.id, fileName, contentType: DOCX });
    await fetch(uploadUrl, { method: 'PUT', body: sample, headers: { 'content-type': DOCX } });
    await route('versions/create', { contractId: rec.id, storageKey, fileName, contentType: DOCX, source: v % 2 === 0 ? 'COUNTERPARTY' : 'INTERNAL', authoringSurface: v === 1 ? 'UPLOAD' : 'WORD_ADDIN', note: v === 1 ? 'First draft' : `Round ${v} of redlines` });
  }
  for (const a of c.approvals ?? []) {
    const { approvalId } = await route('approvals/request', { contractId: rec.id, approverId: owners[a.approver] });
    if (a.decision) await route('approvals/decide', { approvalId, decision: a.decision, comment: 'Reviewed in the demo seed' });
  }
  // Final status last, so approvals/triage do not fight it
  await rest('PATCH', `/rest/contracts/${rec.id}`, { status: c.status });
  created += 1;
  console.log('contract', c.name);
}
console.log(`created ${created} contracts; running the renewal sweep and search reindex`);
console.log('sweep', await route('alerts/run', {}));
console.log('reindex', await route('versions/reindex', {}));
