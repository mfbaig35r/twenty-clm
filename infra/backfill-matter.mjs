// Copies each contract's matter onto its versions, clauses and facts, for rows written before the app did so itself.
//   node infra/backfill-matter.mjs
import fs from 'node:fs';
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const gql = async (query, variables) => {
  const r = await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300)); return j.data;
};
const contracts = []; let after = null;
for (;;) {
  const d = await gql(`query($after: String) { contracts(first: 200, after: $after, filter: { matterId: { is: NOT_NULL } }) { pageInfo { hasNextPage endCursor } edges { node { id matterId } } } }`, { after });
  contracts.push(...d.contracts.edges.map((e) => e.node)); if (!d.contracts.pageInfo.hasNextPage) break; after = d.contracts.pageInfo.endCursor;
}
let versions = 0, clauses = 0, facts = 0;
for (const c of contracts) {
  for (const [name, counter] of [['updateDocumentVersions', 'v'], ['updateDocumentClauses', 'c'], ['updateDocumentEntities', 'e']]) {
    const d = await gql(`mutation($contractId: UUID!, $matterId: UUID!) { ${name}(filter: { contractId: { eq: $contractId }, matterId: { is: NULL } }, data: { matterId: $matterId }) { id } }`, { contractId: c.id, matterId: c.matterId });
    const n = d[name].length; if (counter === 'v') versions += n; else if (counter === 'c') clauses += n; else facts += n;
  }
}
console.log(JSON.stringify({ contractsWithMatter: contracts.length, versions, clauses, facts }));
