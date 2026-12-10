// Security matrix for the dev workspace: each CLM role tries each operation on each object, plus route auth,
// presigned-URL tampering and expiry, object-lock write-once, and the validation rules over REST.
// usage: node infra/security-matrix.mjs            (mints one API key per role on first run; dev only)
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { S3Client, GetObjectCommand, ListObjectsV2Command, DeleteObjectCommand, PutObjectCommand, ListObjectVersionsCommand } from '@aws-sdk/client-s3';
import { createRequire } from 'node:module';
const { getSignedUrl } = createRequire(new URL('../apps/twenty-clm/package.json', import.meta.url))('@aws-sdk/s3-request-presigner');

const BASE = 'http://localhost:2020';
const here = new URL('.', import.meta.url);
const ADMIN_KEY = fs.readFileSync(new URL('../.twenty-local-api-key', here), 'utf8').trim();
const KEYS_PATH = new URL('./.twenty-role-keys.json', here);
const ROLES = ['Attorney', 'Approver', 'Legal Ops', 'Contract viewer'];
const OBJECTS = { contract: 'contracts', documentVersion: 'documentVersions', documentEvent: 'documentEvents', approval: 'approvals', obligation: 'obligations', template: 'templates', routingRule: 'routingRules', signatureRequest: 'signatureRequests', clause: 'clauses', matter: 'matters' };

// Expected writes per role (docs/workspace-roles.md). Reads: everyone. Versions and events: nobody but the app.
const WRITES = {
  Attorney: ['contract', 'obligation', 'approval', 'signatureRequest', 'clause', 'template'],
  Approver: ['approval'],
  'Legal Ops': ['contract', 'approval', 'obligation', 'template', 'routingRule', 'signatureRequest', 'clause', 'matter'],
  'Contract viewer': [],
};
const DELETES = { 'Legal Ops': WRITES['Legal Ops'] };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Twenty rate-limits API keys; pace the probes and wait out a 429 rather than record it.
const call = async (key, method, path, body) => {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(120);
    const r = await fetch(`${BASE}${path}`, { method, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429 && attempt < 8) { await sleep(2000 * (attempt + 1)); continue; }
    let json = null; try { json = await r.json(); } catch { /* no body */ }
    return { status: r.status, json };
  }
};
const meta = async (token, query, variables = {}) => { const r = await fetch(`${BASE}/metadata`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300)); return j.data; };

// --- one API key per role -----------------------------------------------------------------------------
let keys = fs.existsSync(KEYS_PATH) ? JSON.parse(fs.readFileSync(KEYS_PATH, 'utf8')) : {};
if (ROLES.some((r) => !keys[r])) {
  const admin = execSync('python3 /Users/fbaig/Projects/twenty-clm/infra/local-api-key.py --access-token').toString().trim();
  const { getRoles } = await meta(admin, '{ getRoles { id label canBeAssignedToApiKeys } }');
  for (const label of ROLES) {
    if (keys[label]) continue;
    const role = getRoles.find((r) => r.label === label);
    if (!role) throw new Error(`Role ${label} missing: run infra/setup-workspace-roles.mjs first`);
    if (!role.canBeAssignedToApiKeys) await meta(admin, 'mutation($id: UUID!) { updateOneRole(updateRoleInput: { id: $id, update: { canBeAssignedToApiKeys: true } }) { id } }', { id: role.id });
    const expiresAt = new Date(Date.now() + 365 * 86_400_000).toISOString();
    const { createApiKey } = await meta(admin, 'mutation($input: CreateApiKeyInput!) { createApiKey(input: $input) { id } }', { input: { name: `clm-matrix-${label.toLowerCase().replace(/\s+/g, '-')}`, expiresAt, roleId: role.id } });
    const { generateApiKeyToken } = await meta(admin, 'mutation($id: UUID!, $exp: String!) { generateApiKeyToken(apiKeyId: $id, expiresAt: $exp) { token } }', { id: createApiKey.id, exp: expiresAt });
    keys[label] = generateApiKeyToken.token;
    console.log('minted key for', label);
  }
  fs.writeFileSync(KEYS_PATH, JSON.stringify(keys, null, 2));
}

// --- object matrix --------------------------------------------------------------------------------------
const findings = [];
const note = (ok, text) => { if (!ok) findings.push(text); };
const existingId = async (plural) => (await call(ADMIN_KEY, 'GET', `/rest/${plural}?limit=1`)).json?.data?.[plural]?.[0]?.id ?? null;
const rows = [];
let lastDeleteError = '';
for (const role of ROLES) {
  const key = keys[role];
  for (const [singular, plural] of Object.entries(OBJECTS)) {
    const read = (await call(key, 'GET', `/rest/${plural}?limit=1`)).status;
    const createRes = await call(key, 'POST', `/rest/${plural}`, { name: `matrix-probe-${role}` });
    const createdId = createRes.json?.data?.[`create${singular[0].toUpperCase()}${singular.slice(1)}`]?.id ?? null;
    const targetId = createdId ?? (await existingId(plural));
    const before = targetId && !createdId ? (await call(ADMIN_KEY, 'GET', `/rest/${plural}/${targetId}`)).json?.data?.[singular]?.name : null;
    const update = targetId ? (await call(key, 'PATCH', `/rest/${plural}/${targetId}`, { name: createdId ? 'matrix-probe-renamed' : before })).status : null;
    // REST DELETE is a destroy in Twenty; roles get soft delete, which is the GraphQL delete mutation.
    const softDelete = async (k, id) => {
      for (let attempt = 0; ; attempt += 1) {
        const r = await call(k, 'POST', '/graphql', { query: `mutation { delete${singular[0].toUpperCase()}${singular.slice(1)}(id: "${id}") { id } }` });
        const message = r.json?.errors?.[0]?.message ?? '';
        if (/rate limit/i.test(message) && attempt < 6) { await sleep(5000); continue; }
        if (r.json?.errors) { lastDeleteError = message.slice(0, 100); return 403; }
        return r.json?.data ? 200 : r.status;
      }
    };
    const del = createdId ? await softDelete(key, createdId) : null;
    if (createdId && del !== 200) await softDelete(ADMIN_KEY, createdId);
    const canWrite = WRITES[role].includes(singular);
    const canDelete = (DELETES[role] ?? []).includes(singular);
    const r = { role, object: singular, read, create: createRes.status, update, delete: del };
    rows.push(r);
    note(read === 200, `${role} cannot read ${singular} (${read})`);
    note((createRes.status === 200 || createRes.status === 201) === canWrite, `${role} create ${singular}: got ${createRes.status}, expected ${canWrite ? 'allowed' : 'denied'}`);
    note((update === 200) === canWrite, `${role} update ${singular}: got ${update}, expected ${canWrite ? 'allowed' : 'denied'}`);
    if (createdId) note((del === 200) === canDelete, `${role} delete ${singular}: got ${del}, expected ${canDelete ? 'allowed' : 'denied'}${del !== 200 ? ` (${lastDeleteError})` : ''}`);
  }
}
console.table(rows.map((r) => ({ ...r })));

// --- routes --------------------------------------------------------------------------------------------
// Routes do their work as the app. For a signed-in member, Twenty's default client runs as that member within
// the app's role, so the empty-update probe enforces the workspace role. For an API key nobody is "behind" the
// run and the client gets the app's role, so routes refuse API keys unless ROUTES_ACCEPT_API_KEYS is true.
const contractId = await existingId('contracts');
const versionIdForRoutes = await existingId('documentVersions');
const anon = await call(null, 'POST', '/s/alerts/run', {});
note(anon.status === 401 || anon.status === 403, `anonymous call to /s/alerts/run got ${anon.status}`);
console.log('anonymous → /s/alerts/run', anon.status);
const adminToken = execSync('python3 /Users/fbaig/Projects/twenty-clm/infra/local-api-key.py --access-token').toString().trim();
// The app's installed id changes with every reinstall; look it up rather than carry one around.
const APP_UNIVERSAL_ID = fs.readFileSync(new URL('../apps/twenty-clm/src/constants/universal-identifiers.ts', here), 'utf8').match(/APPLICATION_UNIVERSAL_IDENTIFIER\s*=\s*'([0-9a-f-]{36})'/)[1];
const { findManyApplications } = await meta(adminToken, '{ findManyApplications { id universalIdentifier } }');
const installedAppId = findManyApplications.find((a) => a.universalIdentifier === APP_UNIVERSAL_ID)?.id;
if (!installedAppId) throw new Error('Twenty CLM is not installed in this workspace');
const setFlag = (value) => meta(adminToken, 'mutation($v: String!, $app: UUID!) { updateOneApplicationVariable(applicationId: $app, key: "ROUTES_ACCEPT_API_KEYS", value: $v) }', { v: value, app: installedAppId });
const routeProbe = async (label, token, expectDenied) => {
  const r = await call(token, 'POST', '/s/renewals/decide', { contractId, decision: 'RENEGOTIATE', note: 'matrix probe' });
  const u = await call(token, 'POST', '/s/storage/sign-upload', { contractId, fileName: 'probe.docx', contentType: 'application/octet-stream' });
  const d = await call(token, 'POST', '/s/storage/sign-download', { documentVersionId: versionIdForRoutes });
  console.log(`${label} → decide ${r.status}, sign-upload ${u.status}, sign-download ${d.status}`);
  if (expectDenied) { note(r.status === 403, `${label} could call /s/renewals/decide (${r.status})`); note(u.status === 403, `${label} could obtain an upload URL (${u.status})`); }
  else { note(r.status === 200, `${label} was refused /s/renewals/decide (${r.status})`); }
  note(d.status === 200, `${label} could not download (${d.status}); reads should pass for every role`);
};
await setFlag('false'); await sleep(1500);
await routeProbe('Contract viewer key, API keys refused', keys['Contract viewer'], true);
await routeProbe('Attorney key, API keys refused', keys.Attorney, true);
await setFlag('true'); await sleep(1500);
await routeProbe('Contract viewer key, API keys accepted (app role: policy, not a finding)', keys['Contract viewer'], false);
if (keys.viewerUser) {
  const login = await meta('', `mutation { getLoginTokenFromCredentials(email: "${keys.viewerUser.email}", password: "${keys.viewerUser.password}", origin: "${BASE}") { loginToken { token } } }`).catch(() => null);
  const tokens = login && (await meta('', `mutation { getAuthTokensFromLoginToken(loginToken: "${login.getLoginTokenFromCredentials.loginToken.token}", origin: "${BASE}") { tokens { accessOrWorkspaceAgnosticToken { token } } } }`).catch(() => null));
  const personToken = tokens?.getAuthTokensFromLoginToken?.tokens?.accessOrWorkspaceAgnosticToken?.token;
  if (personToken) await routeProbe('Contract viewer person', personToken, true); else console.log('viewer person login failed; skipped');
}
await routeProbe('Admin person', adminToken, false);

// Routes that act on a version check its contract; workspace-wide routes are for administrators (Workspace Apps
// permission); a storage key handed back must sit under the record it is attached to.
const gateProbe = async (label, token, isAdmin) => {
  const digest = await call(token, 'POST', '/s/contracts/digest', { documentVersionId: '00000000-0000-4000-8000-000000000000' });
  const backfill = await call(token, 'POST', '/s/clauses/backfill', { limit: 1 });
  const sweep = await call(token, 'POST', '/s/alerts/run', {});
  const foreign = await call(token, 'POST', '/s/versions/create', { contractId, storageKey: 'contracts/00000000-0000-4000-8000-000000000000/x/probe.docx', fileName: 'probe.docx' });
  console.log(`${label} → digest(unknown version) ${digest.status}, backfill ${backfill.status}, alerts/run ${sweep.status}, foreign storage key ${foreign.status}`);
  if (isAdmin) { note(digest.status === 404, `${label}: unknown version should be 404 (${digest.status})`); note(backfill.status === 200, `${label} was refused the backfill (${backfill.status})`); note(sweep.status === 200, `${label} was refused /s/alerts/run (${sweep.status})`); }
  else { note(backfill.status === 403, `${label} could run the backfill (${backfill.status})`); note(sweep.status === 403, `${label} could run /s/alerts/run (${sweep.status})`); }
  note(foreign.status === 403, `${label} could attach another contract's storage key (${foreign.status})`);
};
if (keys.viewerUser) {
  const login = await meta('', `mutation { getLoginTokenFromCredentials(email: "${keys.viewerUser.email}", password: "${keys.viewerUser.password}", origin: "${BASE}") { loginToken { token } } }`).catch(() => null);
  const tokens = login && (await meta('', `mutation { getAuthTokensFromLoginToken(loginToken: "${login.getLoginTokenFromCredentials.loginToken.token}", origin: "${BASE}") { tokens { accessOrWorkspaceAgnosticToken { token } } } }`).catch(() => null));
  const personToken = tokens?.getAuthTokensFromLoginToken?.tokens?.accessOrWorkspaceAgnosticToken?.token;
  if (personToken) await gateProbe('Contract viewer person, gates', personToken, false);
}
await gateProbe('Admin person, gates', adminToken, true);

// --- presigned URLs -----------------------------------------------------------------------------------
const versionId = await existingId('documentVersions');
const signed = (await call(ADMIN_KEY, 'POST', '/s/storage/sign-download', { documentVersionId: versionId })).json;
const good = (await fetch(signed.downloadUrl)).status;
const tampered = (await fetch(signed.downloadUrl.replace(/(X-Amz-Signature=)([0-9a-f]{6})/, '$1ffffff'))).status;
console.log('presigned download', { good, tampered });
note(good === 200, `presigned download failed (${good})`); note(tampered === 403, `tampered presigned URL was accepted (${tampered})`);
const s3 = new S3Client({ endpoint: 'http://localhost:9000', region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' } });
const key1 = new URL(signed.downloadUrl).pathname.replace(/^\/clm-versions\//, '');
const short = await getSignedUrl(s3, new GetObjectCommand({ Bucket: 'clm-versions', Key: decodeURIComponent(key1) }), { expiresIn: 1 });
await sleep(6000);
const expired = (await fetch(short)).status;
console.log('expired presigned URL', expired); note(expired === 403, `expired presigned URL still served (${expired})`);

// --- object lock ----------------------------------------------------------------------------------------
// A dedicated probe key, so the real exports are never touched: written once, then attacked on every run.
const probeKey = 'event-log/_security-matrix-probe.json';
const probeBody = JSON.stringify({ format: 'twenty-clm-event-log/1', probe: true });
const existingVersions = await s3.send(new ListObjectVersionsCommand({ Bucket: 'clm-signed', Prefix: probeKey }));
if (!(existingVersions.Versions ?? []).length) await s3.send(new PutObjectCommand({ Bucket: 'clm-signed', Key: probeKey, Body: probeBody, ContentType: 'application/json' }));
const versions = (await s3.send(new ListObjectVersionsCommand({ Bucket: 'clm-signed', Prefix: probeKey }))).Versions ?? [];
const oldest = [...versions].sort((a, b) => new Date(a.LastModified) - new Date(b.LastModified))[0];
let delVersion = 'allowed'; try { await s3.send(new DeleteObjectCommand({ Bucket: 'clm-signed', Key: probeKey, VersionId: oldest.VersionId })); } catch (e) { delVersion = e.name; }
let overwrite = 'allowed'; try { await s3.send(new PutObjectCommand({ Bucket: 'clm-signed', Key: probeKey, Body: 'tamper' })); } catch (e) { overwrite = e.name; }
const original = await (await s3.send(new GetObjectCommand({ Bucket: 'clm-signed', Key: probeKey, VersionId: oldest.VersionId }))).Body.transformToString();
console.log('object lock', { key: probeKey, deleteOldestVersion: delVersion, overwrite, originalIntact: original === probeBody, versionsNow: versions.length + (overwrite === 'allowed' ? 1 : 0) });
note(delVersion !== 'allowed', 'a locked version could be deleted');
note(original === probeBody, 'original locked version no longer readable');
if (overwrite === 'allowed') console.log('  note: an overwrite adds a new locked version; every earlier version stays readable');

// --- validation rules over REST --------------------------------------------------------------------------
const noTitle = await call(ADMIN_KEY, 'POST', '/rest/contracts', { name: '' });
if (noTitle.json?.data?.createContract?.id) await call(ADMIN_KEY, 'DELETE', `/rest/contracts/${noTitle.json.data.createContract.id}`);
const badDates = await call(ADMIN_KEY, 'POST', '/rest/contracts', { name: 'matrix dates probe', effectiveDate: '2027-01-10', endDate: '2026-01-01' });
if (badDates.json?.data?.createContract?.id) await call(ADMIN_KEY, 'DELETE', `/rest/contracts/${badDates.json.data.createContract.id}`);
console.log('validation rules over REST', { emptyTitle: noTitle.status, endBeforeStart: badDates.status });
note(noTitle.status >= 400, `contract with empty title accepted over REST (${noTitle.status})`);
note(badDates.status >= 400, `contract with end before start accepted over REST (${badDates.status})`);

console.log(`\n${findings.length} finding(s)`); for (const f of findings) console.log(' -', f);
