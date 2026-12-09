#!/bin/zsh
# Restore the write-task fixture on the TEST instance (:2021, container twenty-app-dev-test) before each rep:
# the Master Lease effective-date proposals go back to PROPOSED and the field is cleared. Proposals are app-write-only
# through the API, so the status is reset in the test database directly. Never points at the dev instance.
set -e
TK=$(cat /Users/fbaig/Projects/twenty-clm/.twenty-test-api-key)
gql() { curl -s -X POST -H 'content-type: application/json' -H "Authorization: Bearer $TK" -d "{\"query\":$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$1")}" http://localhost:2021/graphql; }
IDS=$(gql '{ contracts(filter:{name:{ilike:"%Master Lease%"}}, first:5){ edges{node{ id extractionProposals(filter:{contractField:{eq:"effectiveDate"}}, first:2){ edges{node{ id }}} }}}}' | python3 -c '
import json,sys
d=json.load(sys.stdin)["data"]["contracts"]["edges"]
print(" ".join(e["node"]["id"]+":"+p["node"]["id"] for e in d for p in e["node"]["extractionProposals"]["edges"]))')
SCHEMA=$(docker exec twenty-app-dev-test psql -h /tmp -U postgres -d default -At -c "select schema_name from information_schema.schemata where schema_name like 'workspace_%' limit 1;")
for pair in ${=IDS}; do c=${pair%%:*}; p=${pair##*:}
  gql "mutation { updateContract(id:\"$c\", data:{ effectiveDate:null }){ id } }" >/dev/null
  docker exec twenty-app-dev-test psql -h /tmp -U postgres -d default -At -c "update \"$SCHEMA\".\"_extractionProposal\" set status='PROPOSED', \"decidedAt\"=null, \"autoAccepted\"=false, \"updatedAt\"=now() where id='$p';"
done
gql '{ extractionProposals(filter:{contractField:{eq:"effectiveDate"}, contract:{name:{ilike:"%Master Lease%"}}}, first:3){ edges{node{ status }}}}' | python3 -c 'import json,sys; print("fixture:", [e["node"]["status"] for e in json.load(sys.stdin)["data"]["extractionProposals"]["edges"]])'
