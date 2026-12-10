// The typed client (`twenty-client-sdk`) is generated from the workspace's GraphQL schema into node_modules by
// `twenty app apply` or `twenty app generate-client`, both of which need a running Twenty. CI has none, so the
// schema SDL is kept in the repo and the client is regenerated from it offline.
//
//   node scripts/client-schema.mjs snapshot   # after an apply that changed objects or fields: copy the schema out
//   node scripts/client-schema.mjs restore    # on a fresh checkout or in CI: regenerate the client from the snapshot
//   node scripts/client-schema.mjs check      # exit 1 when the snapshot differs from the generated schema
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSchema, lexicographicSortSchema, printSchema } from 'graphql';
import { GENERATED_CORE_DIR } from 'twenty-client-sdk/generate';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const snapshot = path.join(appRoot, 'client-schema.graphql');
// The package exports no package.json subpath; resolve its generate entry and walk up to the package root.
const require = createRequire(import.meta.url);
const packageRoot = path.resolve(
  path.dirname(require.resolve('twenty-client-sdk/generate')),
  '..',
);
// Where the SDK writes the generated client, by its own constant rather than a path copied from it.
const generated = path.join(
  packageRoot,
  'dist',
  GENERATED_CORE_DIR,
  'schema.graphql',
);
const mode = process.argv[2];
// Two generators print the same schema in different field orders; compare and store the sorted form.
const normalise = (sdl) =>
  printSchema(
    lexicographicSortSchema(buildSchema(sdl, { assumeValidSDL: true })),
  );

if (mode === 'snapshot') {
  if (!fs.existsSync(generated)) {
    console.error(
      `No generated schema at ${generated}; run twenty app generate-client first.`,
    );
    process.exit(1);
  }
  fs.writeFileSync(snapshot, normalise(fs.readFileSync(generated, 'utf8')));
  console.log(
    `snapshot: ${path.relative(appRoot, snapshot)} (${(fs.statSync(snapshot).size / 1024).toFixed(0)} KB)`,
  );
} else if (mode === 'restore') {
  if (!fs.existsSync(snapshot)) {
    console.error(`No snapshot at ${snapshot}.`);
    process.exit(1);
  }
  const { replaceCoreClient } = await import('twenty-client-sdk/generate');
  await replaceCoreClient({
    packageRoot,
    schema: fs.readFileSync(snapshot, 'utf8'),
  });
  console.log(
    `restored the typed client into ${path.relative(appRoot, packageRoot)} from ${path.relative(appRoot, snapshot)}`,
  );
} else if (mode === 'check') {
  const same =
    fs.existsSync(generated) &&
    fs.existsSync(snapshot) &&
    normalise(fs.readFileSync(generated, 'utf8')) ===
      normalise(fs.readFileSync(snapshot, 'utf8'));
  console.log(
    same
      ? 'client schema snapshot is current'
      : 'client schema snapshot differs from the generated schema: run `yarn client:snapshot`',
  );
  process.exit(same ? 0 : 1);
} else {
  console.error(
    'usage: node scripts/client-schema.mjs snapshot | restore | check',
  );
  process.exit(2);
}
