// Removes the people and companies left behind by an earlier demo load: created after Twenty's own seed day and
// before the first contract of the current load, and not a counterparty or contact of any current contract.
// Dry run by default; --i-mean-it destroys. Dev only.
//   node infra/remove-residue.mjs [--after 2026-12-04T12:00:00] [--i-mean-it]
import fs from 'node:fs';
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
if (BASE !== 'http://localhost:2020') { console.error(`dev only (${BASE})`); process.exit(2); }
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const after = process.argv.includes('--after') ? process.argv[process.argv.indexOf('--after') + 1] : '2026-12-04T12:00:00';
const doIt = process.argv.includes('--i-mean-it');
const gql = async (query) => { const r = await (await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message.slice(0, 160)); return r.data; };
const all = async (plural, fields) => { const out = []; for (let cursor = ''; ;) { const d = await gql(`{ ${plural}(first: 200${cursor ? `, after: "${cursor}"` : ''}) { edges { node { ${fields} } } pageInfo { hasNextPage endCursor } } }`); out.push(...d[plural].edges.map((e) => e.node)); if (!d[plural].pageInfo.hasNextPage) break; cursor = d[plural].pageInfo.endCursor; } return out; };
const destroy = async (plural, ids) => { let n = 0; for (let i = 0; i < ids.length; i += 50) { const chunk = JSON.stringify(ids.slice(i, i + 50)); const Name = plural[0].toUpperCase() + plural.slice(1); try { await gql(`mutation { delete${Name}(filter: { id: { in: ${chunk} } }) { id } }`); } catch {} await gql(`mutation { destroy${Name}(filter: { id: { in: ${chunk} } }) { id } }`); n += Math.min(50, ids.length - i); await new Promise((r) => setTimeout(r, 300)); } return n; };

const contracts = await all('contracts', 'id createdAt counterpartyId counterpartyContactId');
const cutoff = contracts.map((c) => c.createdAt).sort()[0] ?? new Date().toISOString();
const keepCompanies = new Set(contracts.map((c) => c.counterpartyId).filter(Boolean));
const keepPeople = new Set(contracts.map((c) => c.counterpartyContactId).filter(Boolean));
const people = (await all('people', 'id createdAt name { firstName lastName }')).filter((p) => p.createdAt > after && p.createdAt < cutoff && !keepPeople.has(p.id));
const companies = (await all('companies', 'id createdAt name')).filter((c) => c.createdAt > after && c.createdAt < cutoff && !keepCompanies.has(c.id));
console.log(`window ${after} .. ${cutoff} (first current contract): ${people.length} people, ${companies.length} companies`);
console.log('  people:', people.map((p) => `${p.name?.firstName ?? ''} ${p.name?.lastName ?? ''}`.trim()).join('; '));
console.log('  companies:', companies.map((c) => c.name).join('; '));
if (!doIt) { console.log('dry run; add --i-mean-it to destroy'); process.exit(0); }
console.log(`people destroyed: ${await destroy('people', people.map((p) => p.id))}; companies destroyed: ${await destroy('companies', companies.map((c) => c.id))}`);
