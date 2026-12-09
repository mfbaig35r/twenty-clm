// Apply the demo status rule (infra/status-rule.mjs) to a workspace. Prints the plan; writes only with --apply.
// usage: node infra/apply-status-rule.mjs [--apply] [--url http://localhost:2020] [--key-file .twenty-local-api-key]
import fs from 'node:fs';
import { decideStatuses } from './status-rule.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback; };
const APPLY = process.argv.includes('--apply');
const BASE = (process.env.TWENTY_URL ?? arg('url', 'http://localhost:2020')).replace(/\/$/, '');
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL(`../${arg('key-file', '.twenty-local-api-key')}`, import.meta.url), 'utf8').trim();
const gql = async (query, variables = {}) => {
  const r = await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300)); return j.data;
};
const page = async (field, selection, filter = '') => {
  const out = []; let after = null;
  for (;;) {
    const d = await gql(`{ ${field}(first: 200${filter}${after ? `, after: "${after}"` : ''}) { edges { node { ${selection} } } pageInfo { hasNextPage endCursor } } }`);
    out.push(...d[field].edges.map((e) => e.node));
    if (!d[field].pageInfo.hasNextPage) return out;
    after = d[field].pageInfo.endCursor;
  }
};
const contracts = await page('contracts', 'id name contractType status effectiveDate endDate');
const parties = await page('documentEntities', 'value contractId', ', filter: { entityType: { eq: PARTY } }');
const partiesBy = new Map();
for (const p of parties) partiesBy.set(p.contractId, [...(partiesBy.get(p.contractId) ?? []), p.value]);
const decisions = decideStatuses(contracts.map((c) => ({ ...c, parties: partiesBy.get(c.id) ?? [] })));
const changes = decisions.filter((d) => d.from !== d.to);
const tally = {};
for (const d of decisions) tally[d.to] = (tally[d.to] ?? 0) + 1;
console.log(`${contracts.length} contracts; after the rule: ${JSON.stringify(tally)}; ${changes.length} change`);
for (const d of changes.sort((a, b) => a.to.localeCompare(b.to) || a.name.localeCompare(b.name)))
  console.log(`  ${d.from.padEnd(10)} -> ${d.to.padEnd(10)} ${d.name.slice(0, 64).padEnd(64)} ${d.reason}${d.supersededBy ? ` (${d.supersededBy.slice(0, 50)})` : ''}`);
if (!APPLY) { console.log('dry run; pass --apply to write'); process.exit(0); }
for (const d of changes)
  await gql(`mutation($id: UUID!, $status: ContractStatusEnum) { updateContract(id: $id, data: { status: $status }) { id } }`, { id: d.id, status: d.to });
console.log(`applied ${changes.length} status changes`);
