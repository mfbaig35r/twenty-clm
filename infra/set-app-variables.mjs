// Sets the app's variables in a workspace through the metadata API, as the Setup tab does.
//   node infra/set-app-variables.mjs --dev                 # local MinIO, OnlyOffice, callback base, dev flags
//   node infra/set-app-variables.mjs KEY=value [KEY=value]  # any variable, e.g. AI_PROVIDER=openai
// Reads TWENTY_URL (default http://localhost:2020) and the API key from TWENTY_API_KEY or .twenty-local-api-key.
import fs from 'node:fs';
import { createRequire } from 'node:module';
process.env.TWENTY_API_URL = process.env.TWENTY_URL ?? 'http://localhost:2020';
process.env.TWENTY_API_KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const { MetadataApiClient } = createRequire(new URL('../apps/twenty-clm/package.json', import.meta.url))('twenty-client-sdk/metadata');
const APP = '58489a33-178c-4ca0-b8dc-2b3634545414';
const DEV = {
  S3_ENDPOINT_INTERNAL: 'http://host.docker.internal:9000',
  S3_ENDPOINT_PUBLIC: 'http://localhost:9000',
  S3_ACCESS_KEY_ID: 'minioadmin',
  S3_SECRET_ACCESS_KEY: 'minioadmin',
  ONLYOFFICE_PUBLIC_URL: 'http://localhost:8080',
  ONLYOFFICE_INTERNAL_URL: 'http://host.docker.internal:8080',
  ONLYOFFICE_JWT_SECRET: 'clm-dev-onlyoffice-secret',
  EDITOR_CALLBACK_BASE_URL: 'http://host.docker.internal:2020',
  ROUTES_ACCEPT_API_KEYS: 'true',
  INTAKE_WEBHOOK_SECRET: 'clm-dev-intake-secret',
};
const pairs = process.argv.includes('--dev') ? Object.entries(DEV) : process.argv.slice(2).filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]);
if (pairs.length === 0) { console.error('usage: node infra/set-app-variables.mjs --dev | KEY=value ...'); process.exit(2); }
const metadata = new MetadataApiClient();
const { findManyApplications } = await metadata.query({ findManyApplications: { id: true, universalIdentifier: true } });
const app = findManyApplications.find((a) => a.universalIdentifier === APP);
if (!app) { console.error('Twenty CLM is not installed in this workspace'); process.exit(1); }
for (const [key, value] of pairs) { await metadata.mutation({ updateOneApplicationVariable: { __args: { applicationId: app.id, key, value } } }); console.log(`${key} set`); }
