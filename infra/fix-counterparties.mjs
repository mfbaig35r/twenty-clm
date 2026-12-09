// Re-picks each contract's counterparty from the PARTY facts the parties pass stored, with the rule that a
// principal (the company bought, the landlord, the lender) beats a party in an ancillary role (a shareholders'
// representative, an agent, a trustee, a parent joining for one section). Deterministic: no model call. Dry run
// by default; --apply writes. People and placeholders are never written as companies.
//   node infra/fix-counterparties.mjs [--apply]
import fs from 'node:fs';
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const APPLY = process.argv.includes('--apply');
const ANCILLARY = /\b(representative|agent|trustee|escrow|custodian|guarantor|witness|counsel|arranger|bookrunner|collateral|administrative|paying|transfer|depositary|notary|observer|affiliate|subsidiar\w*|parent|intervening|acknowledg\w*)\b/i;
const CORPORATE = /\b(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|s\.a|nv|n\.v|bv|b\.v|lp|l\.p|llp|trust|bank|authority|department|university|association|partners|holdings|group|fund|capital|ventures|enterprises|systems|technologies|industries|international|agency|commission|board|council|institute|foundation|society|reit)\b\.?/i;
const meta = async (query) => { const r = await (await fetch(`${BASE}/metadata`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message.slice(0, 200)); return r.data; };
const gql = async (query) => { const r = await (await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message.slice(0, 200)); return r.data; };
const all = async (plural, fields, filter = '') => { const out = []; for (let after = ''; ;) { const d = await gql(`{ ${plural}(first: 200${filter ? `, filter: ${filter}` : ''}${after ? `, after: "${after}"` : ''}) { edges { node { ${fields} } } pageInfo { hasNextPage endCursor } } }`); out.push(...d[plural].edges.map((e) => e.node)); if (!d[plural].pageInfo.hasNextPage) break; after = d[plural].pageInfo.endCursor; } return out; };
const norm = (s) => s.toLowerCase().replace(/[.,;'’"–—-]/g, ' ').replace(/\s+/g, ' ').trim();

const vars = await meta(`{ findManyApplications { universalIdentifier applicationVariables { key value } } }`);
const app = vars.findManyApplications.find((a) => a.universalIdentifier.startsWith('58489a33'));
const ours = (app?.applicationVariables.find((v) => v.key === 'OUR_ENTITIES')?.value ?? '').split('|').map(norm).filter((s) => s.length > 1);
if (ours.length === 0) { console.error('OUR_ENTITIES is not set'); process.exit(2); }
const isOurs = (name, aliases) => [name, ...aliases].map(norm).some((c) => ours.some((o) => c === o || c.startsWith(`${o} `) || c.startsWith(`${o},`) || o.startsWith(`${c} `)));

const contracts = await all('contracts', 'id name counterpartyId counterparty { name }');
const parties = await all('documentEntities', 'contractId value normalizedValue entityRole aliases', '{ entityType: { eq: PARTY } }');
const byContract = new Map();
for (const p of parties) byContract.set(p.contractId, [...(byContract.get(p.contractId) ?? []), p]);
const companies = await all('companies', 'id name');
const companyByName = new Map(companies.map((c) => [norm(c.name), c]));

let changes = 0;
for (const c of contracts) {
  const ps = (byContract.get(c.id) ?? []).map((p) => ({ name: p.normalizedValue || p.value || '', role: p.entityRole ?? '', aliases: (p.aliases ?? '').split(' | ').filter(Boolean) }));
  const others = ps.filter((p) => !isOurs(p.name, p.aliases));
  if (ps.length === others.length || others.length === 0) continue; // we are not present, or everyone is us
  const pick = others.find((p) => !ANCILLARY.test(p.role)) ?? others[0];
  const current = c.counterparty?.name ?? '';
  if (norm(pick.name) === norm(current)) continue;
  if (!CORPORATE.test(pick.name)) { console.log(`  skip (person or no corporate marker): ${c.name.slice(0, 50)} -> ${pick.name} (${pick.role})`); continue; }
  const company = companyByName.get(norm(pick.name));
  console.log(`${APPLY ? 'fix' : 'would fix'}: ${c.name.slice(0, 50)} | ${current || '(none)'} -> ${pick.name} (${pick.role})${company ? '' : ' [new company]'}`);
  changes += 1;
  if (!APPLY) continue;
  let companyId = company?.id;
  if (!companyId) {
    const made = await gql(`mutation { createCompany(data: { name: ${JSON.stringify(pick.name)} }) { id } }`);
    companyId = made.createCompany.id; companyByName.set(norm(pick.name), { id: companyId, name: pick.name });
  }
  await gql(`mutation { updateContract(id: "${c.id}", data: { counterpartyId: "${companyId}" }) { id } }`);
}
console.log(`${changes} contract${changes === 1 ? '' : 's'} ${APPLY ? 'changed' : 'would change'}; add --apply to write`);
