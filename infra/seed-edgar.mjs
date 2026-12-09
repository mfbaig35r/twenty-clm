// Load a company's real material contracts from an EDGAR download (edgar-contracts-kit) into the demo workspace
// as a migrated repository: one contract per exhibit, the counterparty as a Company, the executed copy as a
// .docx version (converted with pandoc), and extraction proposals from the configured provider.
//
// usage: node infra/seed-edgar.mjs [--source <kit download folder>] --self "Plug Power" [--since 2018] [--limit 80]
//        [--include-pay] [--dry-run]
// Without --source it loads the bundled sample: 22 public Plug Power exhibits in infra/samples/edgar (1999 to 2026).
// Needs pandoc on PATH. Idempotent: an exhibit already loaded (by accession in the summary) is skipped.
import fs from 'node:fs';
import { isExecutivePaper } from './status-rule.mjs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]] : [])).filter((p) => p.length));
const BUNDLED = !args.source;
const SOURCE = args.source ?? new URL('./samples/edgar/', import.meta.url).pathname; const SELF = args.self ?? 'Plug Power'; const SINCE = Number(args.since ?? (BUNDLED ? 1999 : 2018)); const LIMIT = Number(args.limit ?? 80);
const INCLUDE_PAY = args['include-pay'] === true || BUNDLED; const DRY = args['dry-run'] === true;
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PAY = /employ|offer letter|severance|retention|award agreement|stock option|option agreement|incentive|\brsu|\bpsu|restricted stock|performance share|compensation|bonus|change in control|change of control|deferred comp|equity plan|stock plan|purchase plan|separation|retirement|indemnif|consulting agreement|transition agreement|director/i;
const NUMBER_ONLY = /^(EX(HIBIT)?[\s.-]*)?[\d.]*[A-Z]?$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rest = async (method, p, body) => {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(400);
    const r = await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 && attempt < 8) { await sleep(4000 * (attempt + 1)); continue; }
    const j = await r.json().catch(() => null);
    // The application's own limit (500 calls a minute across its functions) surfaces as a 500 from inside a route.
    if (r.status === 500 && /rate limit/i.test(JSON.stringify(j)) && attempt < 6) { console.log('  rate limited, waiting a minute'); await sleep(65_000); continue; }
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
const CORP = /\b(Inc|LLC|L\.L\.C|Ltd|Limited|Corp|Corporation|Company|Co|Bank|N\.A|Association|L\.P|LP|plc|PLC|Trust|Partners|Capital|Holdings|Group|GmbH|S\.A|AG|B\.V|Pte|Energy|Finance|Equipment|Management|Securities|Fund|University|Department|Agency|Authority|City|County|State of|Centers|Lending)\b\.?/;
const STOP = /^(the|each|any|all|its|their|certain|those|such|an?|on behalf|together|collectively|as|and|or|by|company|holding company|lessor|lessee|licensor|licensee|supplier|customer|agent|date hereof|other rules)$|^(the|each|any|all|its|their|certain|those|such|an?|on behalf|together|collectively|as|and|or|by)\b|\[|undersigned|listed on|schedule|holder|lender|borrower|purchaser|buyer|seller|investor|party|parties|is dated|dated as of|hereinafter|hereof|herein|repayment/i;
// Everything after the name is description: ", a Delaware corporation", ", as collateral agent", "with an address at", "on its behalf".
const DESCRIPTOR = /,?\s*\b(?:an?\s+(?:[A-Za-z]+\s+){0,3}(?:corporation|company|limited|partnership|bank|banking|national|association|trust|division|société|public|exempt)|(?:[A-Z][a-z]+\s+)?(?:limited liability company|limited partnership)\b|organi[sz]ed\b|incorporated\b|existing\b|with\s+(?:its|an?|principal|offices?|registered)\b|having\b|located\b|whose\b|as\s+(?:[a-z]+\s+)*(?:agent|assignee|trustee|lender|lessor|lessee|purchaser|seller|borrower|guarantor|successor)\b|a division of|acting\b|on\s+(?:its|their)\s+(?:own\s+)?behalf|for\s+itself|together\b|collectively\b|in its capacity|solely\b|d\/b\/a\b|f\/k\/a\b|formerly\b)[\s\S]*$/;
const cleanParty = (raw) => {
  let v = raw.replace(/\((?:[^()]|\([^()]*\))*\)/g, ' ').replace(/\([^)]*$/, ' ').split(/;|\s[-–—]\s/)[0];
  v = v.replace(DESCRIPTOR, '').replace(/,?\s*\bas\s+[a-z]*$/, '').replace(/,?\s*\b(individually|severally|jointly)\b.*$/i, '');
  // Several parties listed: keep the first company.
  v = v.replace(/^(.*?\b(?:LLC|L\.L\.C\.|Inc\.?|Ltd\.?|L\.P\.|LP|Corp\.?|Corporation|Co\.|plc|GmbH|S\.A\.?|N\.A\.|Association|Limited))\s*,\s*[A-Z"“].*$/, '$1');
  v = v.replace(/,?\s*\d{2,5}\s+[A-Z][A-Za-z. ]+(?:Road|Rd|Street|St|Avenue|Ave|Blvd|Boulevard|Drive|Dr|Floor|Suite|Way|Lane|Plaza)\b.*$/, '');
  v = v.replace(/,\s*(?:[A-Z][a-z]+\s*){1,3},\s*(?:[A-Z][a-z]+\s*){1,3}\s*\d{0,5}$/, '');
  return tidy(v).replace(/^(the|THE)\s+/, '').replace(/,$/, '');
};
const isSelf = (name) => name.toLowerCase().includes(SELF.toLowerCase().split(' ')[0].toLowerCase());
const looksLikeParty = (name) => {
  if (!name || name.length < 3 || name.length > 90 || STOP.test(name) || /\d{4}/.test(name)) return false;
  const words = name.split(/\s+/);
  if (words.some((w) => /^[A-Z]\.?$/.test(w)) && !CORP.test(name)) return false;      // "Andrew J"
  if (CORP.test(name)) return true;
  if (/^[A-Z][A-Z&.' -]{2,}$/.test(name)) return true;                                   // "AMAZON"
  return words.length >= 2 && words.every((w) => /^[A-Z][A-Za-z&.'-]*$/.test(w));
};
const titleCase = (s) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The|For|To|By|In|On|With|Between|Among|A|An|Or|As)\b/g, (m) => m.toLowerCase()).replace(/^\w/, (m) => m.toUpperCase()).replace(/\bLlc\b/g, 'LLC').replace(/\bInc\b/g, 'Inc').replace(/\bL\.p\./g, 'L.P.').replace(/\bN\.a\./g, 'N.A.').replace(/\bPpa\b/g, 'PPA').replace(/\bDoe\b/g, 'DOE').replace(/\bLlc,/g, 'LLC,');

/** The text with table furniture and the EDGAR banner removed, so headings and parties read as prose. */
const prose = (plain) => plain.split('\n').filter((l) => !/^\s*[-+:| ]+\s*$/.test(l) && !/^EX-\d/.test(l) && !/^\s*Exhibit \d/i.test(l)).map((l) => l.replace(/\[GRAPHIC\]/g, ' ').replace(/^\s*\|\s*|\s*\|\s*$/g, '').replace(/\s*\|\s*/g, '  ').trim()).join('\n');

/** The other party. "by and between A ... and B ...", or a letter's "From:" line. What it cannot read stays empty. */
const counterpartyFrom = (plain, description) => {
  const text = prose(plain);
  const head = text.slice(0, 6000).replace(/\s+/g, ' ');
  const span = head.match(/\b(?:by and )?(?:between|among)\s+(.{3,500}?)(?:(?<![A-Z])[.;]\s|\s+(?:WHEREAS|RECITALS|WITNESSETH|NOW, THEREFORE|The parties|This Agreement|Background|1\.\s))/i)?.[1] ?? head.match(/\b(?:by and )?(?:between|among)\s+(.{3,300})/i)?.[1];
  if (span) {
    const parts = span.split(/\s*(?:,\s*)?\b(?:and|AND)\s+(?=[A-Z\[“"])/).map(cleanParty).filter(looksLikeParty);
    const other = parts.find((c) => !isSelf(c));
    if (other) return other;
  }
  const from = text.match(/^\s*(?:From|FROM):\s*(.+)$/m)?.[1];
  if (from && looksLikeParty(cleanParty(from)) && !isSelf(from)) return cleanParty(from);
  const d = description.match(/\b(?:with|between|and)\s+([A-Z][A-Za-z0-9&.,' -]{2,80}?)(?:\s+(?:dated|effective|as of)|$)/);
  return d && looksLikeParty(tidy(d[1])) && !isSelf(d[1]) ? tidy(d[1]) : null;
};
const STRONG = /(AGREEMENT|LEASE|SUBLEASE|LICENSE|LICENCE|CONTRACT|INDENTURE|AMENDMENT|WAIVER|CONSENT|CONFIRMATION|GUARANTEE|GUARANTY)/i;
const KEYWORD = /(AGREEMENT|LEASE|LICENSE|LICENCE|CONTRACT|AMENDMENT|LETTER|TERMS|MEMORANDUM|INDENTURE|NOTE|WARRANT|GUARANT|AWARD|ORDER|STATEMENT|WAIVER|CONSENT|CONFIRMATION|SUBLEASE|SCHEDULE)/i;
const titleFrom = (plain, description, row, counterparty) => {
  const described = tidy(description.replace(/&amp;/g, '&'));
  if (described && !NUMBER_ONLY.test(described)) return titleCase(described.replace(/\s*\(incorporated by reference.*$/i, ''));
  const text = prose(plain);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 80);
  const ok = (l) => l.length > 6 && l.length < 110 && !/[:|"“]$/.test(l) && !/^(re|from|to|date|for ffb)\b/i.test(l) && !/^["“|]/.test(l) && !/\bshall\b|\bmeans?\b|\bhereby\b|\bpage \d/i.test(l) && (l === l.toUpperCase() || /^[A-Z][^.]{0,100}$/.test(l));
  const heading = lines.find((l) => ok(l) && STRONG.test(l)) ?? lines.find((l) => ok(l) && KEYWORD.test(l));
  if (heading) return titleCase(heading.replace(/\s*[-–—]\s*(page \d+)?$/i, ''));
  // An uppercase run ending in a keyword, anywhere in the first stretch (OCR'd scans put it mid-line).
  const run = text.slice(0, 4000).replace(/\s+/g, ' ').match(/\b((?:[A-Z][A-Z&,'()-]*\s+){1,8}(?:AGREEMENT|LEASE|LICENSE|CONTRACT|AMENDMENT|NOTE|GUARANTEE|WAIVER|CONSENT|INDENTURE|CONFIRMATION))\b/);
  if (run) return titleCase(run[1].replace(/^(THIS|THE)\s+/, ''));
  if (/^\s*(From|FROM):/m.test(text)) return `Letter agreement${counterparty ? ` with ${counterparty}` : ''}`;
  return `Exhibit ${row.exhibit_type.replace(/^EX-/, '')} (filed ${row.filing_date})`;
};
const typeFrom = (text) => {
  const t = text.toLowerCase();
  if (/non-?disclosure|confidentiality agreement|\bnda\b/.test(t)) return 'NDA';
  if (/employ|offer letter|severance|contrat de travail/.test(t)) return 'EMPLOYMENT';
  if (/securities purchase|debenture|note purchase|loan|credit agreement|indenture|registration rights|forward stock|warrant|guarantee|merger|stock purchase|equity purchase|convertible note|promissory|borrower|lender/.test(t)) return 'OTHER';
  if (/\blease\b|tenancy|sublease/.test(t)) return 'LEASE';
  if (/licen[cs]e/.test(t)) return 'LICENSE';
  if (/statement of work|work order|\bsow\b/.test(t)) return 'SOW';
  if (/supply|purchase agreement|vendor|procurement|manufactur|distribution|services agreement|service agreement|power purchase|hydrogen/.test(t)) return 'VENDOR';
  if (/master|framework|collaboration|joint development|strategic|transaction agreement/.test(t)) return 'MSA';
  if (/subscription|software|saas|hosting/.test(t)) return 'SAAS';
  return 'OTHER';
};

// --- choose the exhibits ----------------------------------------------------------------------------------------
const chosen = [];
for (const row of unique.sort((a, b) => (a.filing_date < b.filing_date ? 1 : -1))) {
  if (Number(row.filing_date.slice(0, 4)) < SINCE) continue;
  const file = path.join(SOURCE, row.local_file);
  if (!fs.existsSync(file)) continue;
  let doc; try { doc = convert(file); } catch { continue; }
  const counterparty = counterpartyFrom(doc.plain, row.description);
  const title = titleFrom(doc.plain, row.description, row, counterparty);
  const opening = `${row.description}\n${title}\n${prose(doc.plain).slice(0, 600)}`;
  if (!INCLUDE_PAY && (PAY.test(opening) || /contrat de travail|employment contract|chairman agreement/i.test(opening))) continue;
  // The title says what a contract is; the body only when the title is just an exhibit number.
  const contractType = /^Exhibit \d/.test(title) ? typeFrom(opening) : typeFrom(`${title}\n${row.description}`);
  chosen.push({ row, doc, title, counterparty, contractType });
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
  const present = existing.find((e) => (e.summary ?? '').includes(c.row.accession) && (e.summary ?? '').includes(c.row.exhibit_type));
  if (present) {
    const versions = (await rest('GET', `/rest/documentVersions?limit=1&filter=contractId[eq]:"${present.id}"`)).data.documentVersions;
    if (versions.length > 0) { skipped += 1; continue; }
  }
  const year = Number(c.row.filing_date.slice(0, 4));
  const contract = present ?? ((await rest('POST', '/rest/contracts', {
    // Provisional: executive paper is in force unless superseded, which infra/apply-status-rule.mjs decides once every
    // document is in and its parties are read; commercial paper older than three years is treated as expired.
    name: c.title, contractType: c.contractType, status: isExecutivePaper({ name: c.title, contractType: c.contractType }) || year >= thisYear - 3 ? 'ACTIVE' : 'EXPIRED', effectiveDate: c.row.filing_date,
    // A person, not a company, sits on the other side of employment paper: no Company record for those.
    ...(c.counterparty && c.contractType !== 'EMPLOYMENT' ? { counterpartyId: await companyId(c.counterparty) } : {}),
    summary: `Migrated from EDGAR: ${c.row.form} ${c.row.accession}, ${c.row.exhibit_type}, filed ${c.row.filing_date}. Source: ${c.row.url}`,
  })).data.createContract);
  const fileName = `${c.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80).trim()}.docx`;
  const up = await route('storage/sign-upload', { contractId: contract.id, fileName, contentType: DOCX });
  await fetch(up.uploadUrl, { method: 'PUT', body: c.doc.docx, headers: { 'content-type': DOCX } });
  const version = await route('versions/create', { contractId: contract.id, storageKey: up.storageKey, fileName, contentType: DOCX, source: 'SIGNED', authoringSurface: 'MIGRATION', note: `Executed copy as filed with the SEC (${c.row.form}, ${c.row.exhibit_type}, ${c.row.filing_date})` });
  try { const p = await route('extractions/propose', { documentVersionId: version.id }); proposals += p.proposed?.length ?? 0; } catch { /* provider off */ }
  loaded += 1;
  console.log(`loaded ${c.row.filing_date} ${c.contractType.padEnd(10)} ${c.title.slice(0, 60)}${c.counterparty ? ` · ${c.counterparty}` : ''}`);
}
console.log(`\n${loaded} contracts loaded, ${skipped} already present, ${proposals} extraction proposals, ${companies.size} companies known`);
console.log('Statuses: run `node infra/apply-status-rule.mjs --apply` once the clause and party passes have finished, so supersession can be read from the documents.');
