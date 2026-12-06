// Uploads a negotiated second version of a contract, made from a local .docx with a few marked edits, so the
// Versions tab has two cut versions to compare. Demo helper; the edits are synthetic and the note says so.
//   node infra/make-demo-v2.mjs <contractId> <path/to/v1.docx>
import fs from 'node:fs';
import { createRequire } from 'node:module';
const PizZip = createRequire(new URL('../apps/twenty-clm/package.json', import.meta.url))('pizzip');

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const [, , contractId, source] = process.argv;
if (!contractId || !source) { console.error('usage: node infra/make-demo-v2.mjs <contractId> <v1.docx>'); process.exit(1); }

const zip = new PizZip(fs.readFileSync(source));
let xml = zip.file('word/document.xml').asText();
const paragraphs = [...xml.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)].map((m) => ({ xml: m[0], index: m.index, text: [...m[0].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join('') }));
const edits = [];

// 1. Change a number of days where one exists.
const days = paragraphs.find((p) => /\b(\d{1,3})\) days\b/.test(p.text) || /\b(\d{1,3}) days\b/.test(p.text));
if (days) {
  const m = days.text.match(/([a-z-]+ )?\((\d{1,3})\) days|(\d{1,3}) days/i);
  const n = Number(m[2] ?? m[3]); const next = n + 15;
  const before = m[0]; const after = m[2] ? `(${next}) days` : `${next} days`;
  const replacement = days.xml.replace(before.includes('(') ? `(${n}) days` : `${n} days`, after);
  if (replacement !== days.xml) { xml = xml.replace(days.xml, replacement); edits.push(`${n} days to ${next} days`); }
}
// 2. Remove a short numbered clause from the middle of the document.
const numbered = paragraphs.filter((p) => /^\s*\d{1,2}\.\s+[A-Z]/.test(p.text) && p.text.length < 600);
const victim = numbered[Math.floor(numbered.length / 2)];
if (victim) { xml = xml.replace(victim.xml, ''); edits.push(`removed "${victim.text.slice(0, 50)}"`); }
// 3. Add a clause before the signature block.
const witness = paragraphs.find((p) => /IN WITNESS WHEREOF/i.test(p.text));
const added = '<w:p><w:r><w:t xml:space="preserve">Insurance. Lessee shall maintain, at its own cost, commercial general liability insurance of not less than USD 5,000,000 per occurrence naming Lessor as additional insured, and shall provide certificates on request.</w:t></w:r></w:p>';
if (witness) { xml = xml.replace(witness.xml, added + witness.xml); edits.push('added an Insurance clause'); }
else xml = xml.replace('</w:body>', added + '</w:body>');
zip.file('word/document.xml', xml);
const bytes = zip.generate({ type: 'nodebuffer' });

const route = async (p, b) => { const r = await fetch(`${BASE}/s/${p}`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json().catch(() => null); if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j; };
const fileName = 'Negotiated draft v2.docx';
const up = await route('storage/sign-upload', { contractId, fileName, contentType: DOCX });
await fetch(up.uploadUrl, { method: 'PUT', body: bytes, headers: { 'content-type': DOCX } });
const version = await route('versions/create', { contractId, storageKey: up.storageKey, fileName, contentType: DOCX, source: 'INTERNAL', authoringSurface: 'UPLOAD', note: `Demo redline: ${edits.join('; ')}` });
console.log(JSON.stringify({ documentVersionId: version.documentVersionId ?? version.id ?? version, edits }));
