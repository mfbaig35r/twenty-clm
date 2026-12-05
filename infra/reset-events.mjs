// Dev only: wipe the document event log (needs the object's delete actions temporarily enabled).
import fs from 'node:fs';
const BASE = 'http://localhost:2020'; const KEY = fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const gql = async (query) => (await (await fetch(`${BASE}/graphql`, { method: 'POST', headers: H, body: JSON.stringify({ query }) })).json());
for (let round = 0; round < 5; round += 1) {
  const list = await gql('{ documentEvents(first: 200) { edges { node { id } } } }');
  const ids = (list.data?.documentEvents?.edges ?? []).map((e) => e.node.id);
  if (!ids.length) break;
  const del = await gql(`mutation { deleteDocumentEvents(filter: { id: { in: ${JSON.stringify(ids)} } }) { id } }`);
  const destroy = await gql(`mutation { destroyDocumentEvents(filter: { id: { in: ${JSON.stringify(ids)} } }) { id } }`);
  console.log('round', round, 'ids', ids.length, 'deleted', del.data?.deleteDocumentEvents?.length ?? del.errors?.[0]?.message?.slice(0, 120), 'destroyed', destroy.data?.destroyDocumentEvents?.length ?? destroy.errors?.[0]?.message?.slice(0, 120));
}
const left = await gql('{ documentEvents(first: 5) { totalCount } }');
console.log('remaining', JSON.stringify(left.data ?? left.errors?.[0]?.message));
