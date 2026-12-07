// Re-reads the rule facts of every cut version (no model, no re-cut) and re-checks open proposals.
//   node infra/refresh-facts.mjs [--limit=5]
import fs from 'node:fs';
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? 5);
let after = null, versions = 0, errors = 0, before = 0, afterN = 0, reverified = 0, retyped = 0;
const started = Date.now();
for (let round = 1; ; round++) {
  let data;
  try {
    const r = await fetch(`${BASE}/s/facts/refresh`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ limit, after }) });
    if (!r.ok) { console.log(`round ${round}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}; waiting 65 s`); await new Promise((f) => setTimeout(f, 65000)); continue; }
    data = await r.json();
  } catch (e) { console.log(`round ${round}: ${e.message}; waiting 30 s`); await new Promise((f) => setTimeout(f, 30000)); continue; }
  if (!data.processed) break;
  // The app's own rate limit: wait out the window and redo this page rather than count it as failed.
  if (data.results.some((x) => /rate limit/i.test(x.error ?? ''))) { console.log(`round ${round}: rate limited; waiting 65 s and retrying the page`); await new Promise((f) => setTimeout(f, 65000)); continue; }
  for (const x of data.results) { versions += 1; if (x.error) { errors += 1; console.log(`  FAIL ${x.fileName}: ${x.error}`); continue; } before += x.factsBefore ?? 0; afterN += x.factsAfter ?? 0; reverified += x.reverified ?? 0; retyped += x.retyped ?? 0; }
  console.log(`round ${round}: ${versions} versions, ${Math.round((Date.now() - started) / 1000)} s`);
  after = data.cursor;
}
console.log(JSON.stringify({ versions, errors, factsBefore: before, factsAfter: afterN, proposalsReverified: reverified, clausesRetyped: retyped, seconds: Math.round((Date.now() - started) / 1000) }));
