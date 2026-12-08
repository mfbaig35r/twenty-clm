#!/bin/zsh
# Clears the dev workspace's CLM repository to load another demo company. Dumps the database first, records the
# counterparty companies and people the current contracts point at, uninstalls and reinstalls the app (the only
# clean way to drop every CLM record), restores the dev variables, then removes those companies and people so
# the next seed starts from Twenty's own seed data. Dev only; refuses any URL but localhost:2020.
#
#   infra/reset-demo.sh --self "DocuSign, Inc.|DocuSign Inc.|Docusign"   # OUR_ENTITIES for the next company
set -e
set -o pipefail
cd "$(dirname "$0")/.."
BASE=${TWENTY_URL:-http://localhost:2020}
[[ "$BASE" == "http://localhost:2020" ]] || { echo "reset-demo is for the dev workspace only ($BASE given)"; exit 2; }
SELF=""
[[ "$1" == "--self" ]] && SELF="$2"
[[ -n "$SELF" ]] || { echo "usage: infra/reset-demo.sh --self 'Name|Alias|Alias'"; exit 2; }
KEY=$(cat .twenty-local-api-key)

echo "== 1. dump"; ./infra/backup-dev-db.sh

echo "== 2. collect the companies and people the current contracts point at"
node --input-type=module - "$BASE" "$KEY" <<'JS' > /tmp/clm-reset-ids.json
const [base, key] = process.argv.slice(2);
const gql = async (query) => { const r = await (await fetch(`${base}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message); return r.data; };
const all = async (plural, fields) => { const out = []; for (let after = ''; ;) { const d = await gql(`{ ${plural}(first: 200${after ? `, after: "${after}"` : ''}) { edges { node { ${fields} } } pageInfo { hasNextPage endCursor } } }`); out.push(...d[plural].edges.map((e) => e.node)); if (!d[plural].pageInfo.hasNextPage) break; after = d[plural].pageInfo.endCursor; } return out; };
const contracts = await all('contracts', 'id counterpartyId counterpartyContactId');
const companyIds = [...new Set(contracts.map((c) => c.counterpartyId).filter(Boolean))];
const people = await all('people', 'id companyId');
const personIds = [...new Set([...contracts.map((c) => c.counterpartyContactId).filter(Boolean), ...people.filter((p) => companyIds.includes(p.companyId)).map((p) => p.id)])];
console.log(JSON.stringify({ contracts: contracts.length, companyIds, personIds }));
JS
python3 -c "import json; d=json.load(open('/tmp/clm-reset-ids.json')); print(f\"   {d['contracts']} contracts, {len(d['companyIds'])} companies, {len(d['personIds'])} people to remove\")"

echo "== 3. uninstall and reinstall the app (drops every CLM record)"
cd apps/twenty-clm
twenty app uninstall --yes 2>&1 | tail -1
twenty app apply 2>&1 | tail -2
cd ../..

echo "== 4. dev variables"
node infra/set-app-variables.mjs --dev | tail -1
node infra/set-app-variables.mjs "OUR_ENTITIES=$SELF" "EVENT_LOG_SIGNING_SECRET=clm-dev-event-log-signing-secret" | tail -1

echo "== 5. remove the collected companies and people"
node --input-type=module - "$BASE" "$KEY" <<'JS'
import fs from 'node:fs';
const [base, key] = process.argv.slice(2);
const ids = JSON.parse(fs.readFileSync('/tmp/clm-reset-ids.json', 'utf8'));
const gql = async (query) => { const r = await (await fetch(`${base}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (r.errors) throw new Error(r.errors[0].message.slice(0, 160)); return r.data; };
const destroy = async (plural, list) => { let n = 0; for (let i = 0; i < list.length; i += 50) { const chunk = JSON.stringify(list.slice(i, i + 50)); try { await gql(`mutation { delete${plural[0].toUpperCase()}${plural.slice(1)}(filter: { id: { in: ${chunk} } }) { id } }`); } catch {} await gql(`mutation { destroy${plural[0].toUpperCase()}${plural.slice(1)}(filter: { id: { in: ${chunk} } }) { id } }`); n += Math.min(50, list.length - i); await new Promise((r) => setTimeout(r, 300)); } return n; };
console.log(`   people destroyed: ${await destroy('people', ids.personIds)}`);
console.log(`   companies destroyed: ${await destroy('companies', ids.companyIds)}`);
JS
echo "== done. Remember: the model key must be entered again in Settings > Apps > Twenty CLM > Setup."
