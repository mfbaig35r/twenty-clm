// Cuts every stored .docx version into clauses, a few per call, until none is left.
//   node infra/backfill-clauses.mjs            versions without clauses only
//   node infra/backfill-clauses.mjs --force    re-cut everything (after a segmenter change)
import fs from 'node:fs';

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const force = process.argv.includes('--force');
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? 5);

let after = null;
let total = 0, failed = 0, fallback = 0, coverageSum = 0;
const started = Date.now();
for (let round = 1; ; round++) {
  let data;
  try {
    const r = await fetch(`${BASE}/s/clauses/backfill`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ limit, force, after }) });
    if (!r.ok) { console.log(`round ${round}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}; waiting 65 s`); await new Promise((f) => setTimeout(f, 65000)); continue; }
    data = await r.json();
  } catch (e) { console.log(`round ${round}: ${e.message}; waiting 30 s`); await new Promise((f) => setTimeout(f, 30000)); continue; }
  if (!data.processed) break;
  for (const x of data.results) {
    total += 1;
    if (x.error) { failed += 1; console.log(`  FAIL ${x.fileName}: ${x.error}`); continue; }
    if (x.skipped) continue;
    coverageSum += x.coverage; if (x.fallback) fallback += 1;
  }
  console.log(`round ${round}: ${data.processed} done, ${data.remaining ?? '?'} without clauses remain, ${Math.round((Date.now() - started) / 1000)} s`);
  after = force ? data.cursor : null;
}
console.log(JSON.stringify({ versions: total, failed, fallback, meanCoverage: total - failed ? Number((coverageSum / (total - failed)).toFixed(4)) : null, seconds: Math.round((Date.now() - started) / 1000) }));
