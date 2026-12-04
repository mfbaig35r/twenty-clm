// Create the Twenty CLM workspace roles (Attorney, Approver, Legal Ops, Contract viewer).
// A marketplace app may not ship member-assignable roles, so this runs once per workspace as an admin.
// usage: TWENTY_URL=http://localhost:2020 TWENTY_TOKEN=<admin access token or API key with settings rights> node infra/setup-workspace-roles.mjs
import { execSync } from 'node:child_process';

const BASE = (process.env.TWENTY_URL ?? 'http://localhost:2020').replace(/\/$/, '');
const TOKEN = process.env.TWENTY_TOKEN ?? execSync('python3 /Users/fbaig/Projects/twenty-clm/infra/local-api-key.py --access-token').toString().trim();

const gql = async (query, variables = {}) => {
  const r = await fetch(`${BASE}/metadata`, { method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 400));
  return j.data;
};

const CLM = ['contract', 'documentVersion', 'template', 'clause', 'obligation', 'approval', 'signatureRequest', 'matter', 'routingRule'];
const WRITE = { canReadObjectRecords: true, canUpdateObjectRecords: true, canSoftDeleteObjectRecords: false, canDestroyObjectRecords: false };
const WRITE_DELETE = { ...WRITE, canSoftDeleteObjectRecords: true };
const READ = { canReadObjectRecords: true, canUpdateObjectRecords: false, canSoftDeleteObjectRecords: false, canDestroyObjectRecords: false };

// Read everything in the workspace; write only what the role is for. Document Version stays app-write-only regardless.
const ROLES = [
  { label: 'Attorney', icon: 'IconScale', description: 'Runs contracts day to day: drafts, versions, approvals, obligations, clause library. No deletes, no routing changes.',
    objects: { contract: WRITE, obligation: WRITE, approval: WRITE, signatureRequest: WRITE, clause: WRITE, template: WRITE, matter: READ, routingRule: READ } },
  { label: 'Approver', icon: 'IconGavel', description: 'Reads everything, decides approvals, changes nothing else.',
    objects: { approval: WRITE } },
  { label: 'Legal Ops', icon: 'IconSettings', description: 'Owns the system: everything an attorney can do plus routing rules, matters and soft deletes on CLM objects.',
    objects: Object.fromEntries(CLM.filter((o) => o !== 'documentVersion').map((o) => [o, WRITE_DELETE])) },
  { label: 'Contract viewer', icon: 'IconEye', description: 'Read-only across contracts and versions, for auditors and the business.', objects: {} },
];

const { objects } = await gql(`{ objects(paging: { first: 500 }) { edges { node { id nameSingular } } } }`);
const idByName = Object.fromEntries(objects.edges.map((e) => [e.node.nameSingular, e.node.id]));
const { getRoles } = await gql(`{ getRoles { id label } }`);

for (const role of ROLES) {
  let existing = getRoles.find((r) => r.label === role.label);
  if (!existing) {
    const data = await gql(`mutation($input: CreateRoleInput!) { createOneRole(createRoleInput: $input) { id label } }`, {
      input: { label: role.label, icon: role.icon, description: role.description, canBeAssignedToUsers: true, canBeAssignedToApiKeys: false, canBeAssignedToAgents: false,
        canReadAllObjectRecords: true, canUpdateAllObjectRecords: false, canSoftDeleteAllObjectRecords: false, canDestroyAllObjectRecords: false, canUpdateAllSettings: false },
    });
    existing = data.createOneRole;
    console.log('created', role.label, existing.id);
  } else {
    console.log('exists ', role.label, existing.id);
  }
  const objectPermissions = Object.entries(role.objects).filter(([name]) => idByName[name]).map(([name, perms]) => ({ objectMetadataId: idByName[name], ...perms }));
  if (objectPermissions.length) {
    await gql(`mutation($input: UpsertObjectPermissionsInput!) { upsertObjectPermissions(upsertObjectPermissionsInput: $input) { objectMetadataId } }`, { input: { roleId: existing.id, objectPermissions } });
    console.log('  permissions set on', objectPermissions.length, 'objects');
  }
}
const after = await gql(`{ getRoles { id label canBeAssignedToUsers canReadAllObjectRecords canUpdateAllObjectRecords } }`);
console.table(after.getRoles.filter((r) => ROLES.some((x) => x.label === r.label)));
