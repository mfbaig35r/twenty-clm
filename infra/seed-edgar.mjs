// Load a company's real material contracts from an EDGAR download (edgar-contracts-kit) into the demo workspace
// as a migrated repository: one contract per exhibit, the counterparty as a Company, the executed copy as a
// .docx version (converted with pandoc), and extraction proposals from the configured provider.
//
// usage: node infra/seed-edgar.mjs --source <kit download folder> --self "Plug Power" [--since 2018] [--limit 80]
//        [--include-pay] [--dry-run]
// Needs pandoc on PATH. Idempotent: an exhibit already loaded (by accession in the summary) is skipped.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]] : [])).filter((p) => p.length));
const SOURCE = args.source; const SELF = args.self ?? 'Plug Power'; const SINCE = Number(args.since ?? 2018); const LIMIT = Number(args.limit ?? 80);
const INCLUDE_PAY = args['include-pay'] === true; const DRY = args['dry-run'] === true;
if (!SOURCE) { console.error('usage: node infra/seed-edgar.mjs --source <folder> --self "<own company name>" [--since 2018] [--limit 80] [--include-pay] [--dry-run]'); process.exit(2); }
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PAY = /employ|offer letter|severance|retention|award agreement|stock option|option agreement|incentive|\brsu|\bpsu|restricted stock|performance share|compensation|bonus|change in control|change of control|deferred comp|equity plan|stock plan|purchase plan|separation|retirement|indemnif|consulting agreement|transition agreement|director/i;
const NUMBER_ONLY = /^(EX(HIBIT)?[\s.-]*)?[\d.]*[A-Z]?$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rest = async (method, p, body) => {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(150);
    const r = await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 && attempt < 8) { await sleep(4000 * (attempt + 1)); continue; }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j).slice(0, 160)}`);
    return j;
  }
};
const route = (p, b) => rest('POST', `/s/${p}`, b);

// --- the register ---------------------------------------------------------------------------------------------
const csv = fs.readFileSync(path.join(SOURCE, 'contracts_index.csv'), 'utf8');
const parseCsv = (text) => { const rows = []; let row = [], cell = '', q = false; for (let i = 0; i < text.length; i += 1) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') q = false; else cell += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; } if (cell || row.length) { row.push(cell); rows.push(row); } return rows; };
const [header, ...lines] = parseCsv(csv);
const all = lines.filter((l) => l.length === header.length).map((l) => Object.fromEntries(header.map((h, i) => [h, l[i]])));
const unique = [...new Map(all.filter((r) => !r.duplicate_of).map((r) => [r.local_file, r])).values()];

// --- reading an exhibit -----------------------------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'edgar-seed-'));
const asHtml = (file) => (/\.html?$/i.test(file) ? fs.readFileSync(file) : Buffer.from(`<html><body><pre>${fs.readFileSync(file, 'latin1').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre></body></html>`));
const convert = (file) => {
  const html = path.join(tmp, `${path.basename(file)}.html`); fs.writeFileSync(html, asHtml(file));
  const docx = path.join(tmp, `${path.basename(file)}.docx`);
  execFileSync('pandoc', [html, '-f', 'html', '-t', 'docx', '-o', docx], { stdio: 'ignore' });
  const plain = execFileSync('pandoc', [html, '-f', 'html', '-t', 'plain', '--wrap=none'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { docx: fs.readFileSync(docx), plain: plain.replace(/ /g, ' ') };
};
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/^[\s"“”(]+|[\s"“”),.;:]+$/g, '').trim();
const ENTITY = /,?\s*(an?\s+[A-Z][a-z]+(?:\s+[a-z]+)*\s+(?:corporation|company|limited liability company|limited partnership|partnership|L\.?L\.?C\.?|bank|association|trust|inc\.?|ltd\.?)|organized under[^,)]*|with (?:its )?(?:principal )?(?:offices?|place of business)[^,)]*|having its[^,)]*)/gi;
const cleanParty = (raw) => tidy(raw.replace(/\((?:[^()]|\([^()]*\))*\)/g, '').replace(ENTITY, '').replace(/\b(the|THE)\s*$/, ''));
const isSelf = (name) => name.toLowerCase().includes(SELF.toLowerCase().split(' ')[0].toLowerCase());
const titleCase = (s) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The|For|To|By|In|On|With|Between|Among)\b/g, (m) => m.toLowerCase()).replace(/^\w/, (m) => m.toUpperCase()).replace(/\bLlc\b/g, 'LLC').replace(/\bInc\b/g, 'Inc').replace(/\bL\.p\./g, 'L.P.');

/** The other party in "by and between A ... and B ...". Best effort; what it cannot read stays empty for legal to fill. */
const counterpartyFrom = (plain, description) => {
  const head = plain.slice(0, 4000).replace(/\s+/g, ' ');
  const m = head.match(/\b(?:by and )?(?:between|among)\s+(.{3,220}?)\s+and\s+(.{3,220}?)(?:[.;]|\s+(?:WHEREAS|RECITALS|WITNESSETH|NOW, THEREFORE|The parties|This Agreement|1\.|Background))/i);
  const candidates = m ? [cleanParty(m[1]), cleanParty(m[2])] : [];
  const other = candidates.find((c) => c && !isSelf(c) && c.length < 90 && /[A-Za-z]/.test(c));
  if (other) return other;
  const d = description.match(/\b(?:with|between|and)\s+([A-Z][A-Za-z0-9&.,' -]{2,80}?)(?:\s+(?:dated|effective|as of)|$)/);
  return d && !isSelf(d[1]) ? tidy(d[1]) : null;
};
const titleFrom = (plain, description, row) => {
  const described = tidy(description.replace(/&amp;/g, '&'));
  if (described && !NUMBER_ONLY.test(described)) return titleCase(described.replace(/\s*\(incorporated by reference.*$/i, ''));
  const heading = plain.split('\n').map((l) => l.trim()).filter((l) => l.length > 6 && l.length < 110 && /(AGREEMENT|LEASE|LICENSE|LICENCE|CONTRACT|AMENDMENT|LETTER|TERMS|MEMORANDUM|INDENTURE|NOTE|WARRANT|GUARANT|PLAN|AWARD|ORDER|STATEMENT)/i.test(l) && !/^exhibit/i.test(l)).slice(0, 1)[0];
  return heading ? titleCase(heading) : `${row.exhibit_type} filed ${row.filing_date}`;
};
const typeFrom = (text) => {
  const t = text.toLowerCase();
  if (/non-?disclosure|confidentiality agreement|\bnda\b/.test(t)) return 'NDA';
  if (/\blease\b|tenancy|sublease/.test(t)) return 'LEASE';
  if (/licen[cs]e/.test(t)) return 'LICENSE';
  if (/statement of work|work order|\bsow\b/.test(t)) return 'SOW';
  if (/supply|purchase agreement|vendor|procurement|manufactur|distribution|services agreement|service agreement/.test(t)) return 'VENDOR';
  if (/master|framework|collaboration|joint development|strategic/.test(t)) return 'MSA';
  if (/subscription|software|saas|hosting/.test(t)) return 'SAAS';
  if (/employ|offer letter|severance/.test(t)) return 'EMPLOYMENT';
  return 'OTHER';
};

// --- choose the exhibits ----------------------------------------------------------------------------------------
const chosen = [];
for (const row of unique.sort((a, b) => (a.filing_date < b.filing_date ? 1 : -1))) {
  if (Number(row.filing_date.slice(0, 4)) < SINCE) continue;
  const file = path.join(SOURCE, row.local_file);
  if (!fs.existsSync(file)) continue;
  let doc; try { doc = convert(file); } catch { continue; }
  const probe = `${row.description}\n${doc.plain.slice(0, 1500)}`;
  if (!INCLUDE_PAY && PAY.test(probe)) continue;
  chosen.push({ row, doc, title: titleFrom(doc.plain, row.description, row), counterparty: counterpartyFrom(doc.plain, row.description), contractType: typeFrom(probe) });
  if (chosen.length >= LIMIT) break;
}
console.log(`${unique.length} unique exhibits, ${chosen.length} chosen (since ${SINCE}, limit ${LIMIT}, pay ${INCLUDE_PAY ? 'included' : 'excluded'})`);
if (DRY) { for (const c of chosen) console.log(`${c.row.filing_date} | ${c.contractType.padEnd(10)} | ${(c.counterparty ?? '(no counterparty read)').padEnd(44).slice(0, 44)} | ${c.title}`); process.exit(0); }

// --- load ----------------------------------------------------------------------------------------------------------
const companies = new Map((await rest('GET', '/rest/companies?limit=200')).data.companies.map((c) => [c.name.toLowerCase(), c.id]));
const companyId = async (name) => {
  const key = name.toLowerCase();
  if (!companies.has(key)) { const made = await rest('POST', '/rest/companies', { name }); companies.set(key, made.data.createCompany.id); }
  return companies.get(key);
};
const existing = (await rest('GET', '/rest/contracts?limit=200')).data.contracts;
const thisYear = new Date().getUTCFullYear();
let loaded = 0, skipped = 0, proposals = 0;
for (const c of chosen) {
  if (existing.find((e) => (e.summary ?? '').includes(c.row.accession) && (e.summary ?? '').includes(c.row.exhibit_type))) { skipped += 1; continue; }
  const year = Number(c.row.filing_date.slice(0, 4));
  const contract = (await rest('POST', '/rest/contracts', {
    name: c.title, contractType: c.contractType, status: year >= thisYear - 3 ? 'ACTIVE' : 'EXPIRED', effectiveDate: c.row.filing_date,
    ...(c.counterparty ? { counterpartyId: await companyId(c.counterparty) } : {}),
    summary: `Migrated from EDGAR: ${c.row.form} ${c.row.accession}, ${c.row.exhibit_type}, filed ${c.row.filing_date}. Source: ${c.row.url}`,
  })).data.createContract;
  const fileName = `${c.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80).trim()}.docx`;
  const up = await route('storage/sign-upload', { contractId: contract.id, fileName, contentType: DOCX });
  await fetch(up.uploadUrl, { method: 'PUT', body: c.doc.docx, headers: { 'content-type': DOCX } });
  const version = await route('versions/create', { contractId: contract.id, storageKey: up.storageKey, fileName, contentType: DOCX, source: 'SIGNED', authoringSurface: 'MIGRATION', note: `Executed copy as filed with the SEC (${c.row.form}, ${c.row.exhibit_type}, ${c.row.filing_date})` });
  try { const p = await route('extractions/propose', { documentVersionId: version.id }); proposals += p.proposed?.length ?? 0; } catch { /* provider off */ }
  loaded += 1;
  console.log(`loaded ${c.row.filing_date} ${c.contractType.padEnd(10)} ${c.title.slice(0, 60)}${c.counterparty ? ` · ${c.counterparty}` : ''}`);
}
console.log(`\n${loaded} contracts loaded, ${skipped} already present, ${proposals} extraction proposals, ${companies.size} companies known`);
