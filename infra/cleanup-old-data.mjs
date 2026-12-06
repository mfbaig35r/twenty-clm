// Dev only: remove every contract that is not an EDGAR migration, with its versions, proposals, approvals,
// obligations and signature requests, plus orphaned versions. The audit log is left as it is.
import fs from 'node:fs';
const BASE = 'http://localhost:2020'; const KEY = fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const gql = async (query) => { const r = await (await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message.slice(0, 160)); return r.data; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const list = async (plural, filter) => { const out = []; let after = ''; for (;;) { const d = await gql(`{ ${plural}(first: 200${filter ? `, filter: ${filter}` : ''}${after ? `, after: "${after}"` : ''}) { edges { node { id } } pageInfo { hasNextPage endCursor } } }`); out.push(...d[plural].edges.map((e) => e.node.id)); if (!d[plural].pageInfo.hasNextPage) break; after = d[plural].pageInfo.endCursor; } return out; };
const destroyAll = async (singular, plural, ids) => { let n = 0; for (let i = 0; i < ids.length; i += 50) { const chunk = JSON.stringify(ids.slice(i, i + 50)); try { await gql(`mutation { delete${cap(plural)}(filter: { id: { in: ${chunk} } }) { id } }`); } catch { /* already soft-deleted */ } await gql(`mutation { destroy${cap(plural)}(filter: { id: { in: ${chunk} } }) { id } }`); n += Math.min(50, ids.length - i); await sleep(300); } return n; };

const contracts = [];
for (let after = ''; ;) {
  const d = await gql(`{ contracts(first: 200${after ? `, after: "${after}"` : ''}) { edges { node { id name summary } } pageInfo { hasNextPage endCursor } } }`);
  contracts.push(...d.contracts.edges.map((e) => e.node));
  if (!d.contracts.pageInfo.hasNextPage) break;
  after = d.contracts.pageInfo.endCursor;
}
const old = contracts.filter((c) => !(c.summary ?? '').includes('Migrated from EDGAR'));
console.log(`${contracts.length} contracts, ${old.length} to remove:`); for (const c of old) console.log('  -', c.name);
const ids = old.map((c) => c.id);
if (ids.length) {
  const inOld = `{ contractId: { in: ${JSON.stringify(ids)} } }`;
  for (const [singular, plural] of [['extractionProposal', 'extractionProposals'], ['approval', 'approvals'], ['obligation', 'obligations'], ['signatureRequest', 'signatureRequests'], ['documentVersion', 'documentVersions']]) {
    const dep = await list(plural, inOld); console.log(`${plural}: ${await destroyAll(singular, plural, dep)} destroyed`);
  }
  console.log(`contracts: ${await destroyAll('contract', 'contracts', ids)} destroyed`);
}
const orphans = await list('documentVersions', '{ contractId: { is: NULL } }');
console.log(`orphan versions: ${await destroyAll('documentVersion', 'documentVersions', orphans)} destroyed`);
const orphanProposals = await list('extractionProposals', '{ contractId: { is: NULL } }');
console.log(`orphan proposals: ${await destroyAll('extractionProposal', 'extractionProposals', orphanProposals)} destroyed`);
for (const o of ['contracts', 'documentVersions', 'extractionProposals', 'approvals', 'obligations', 'documentEvents']) console.log(`${o} left: ${(await gql(`{ ${o}(first: 1) { totalCount } }`))[o].totalCount}`);
