// Model-labels every cut version: subjects and types for the clauses, parties from the opening.
//   node infra/label-clauses.mjs [--limit=3] [--no-parties] [--no-subjects] [--no-digest] [--skip-done]
//   --obligations also proposes obligations from the clauses (off by default).
//   --skip-done leaves alone versions whose clauses already have summaries and whose contract already has a digest.
import fs from 'node:fs';

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const limit = Number(process.argv.find((a) => a.startsWith('--limit='))?.slice(8) ?? 3);
const parties = !process.argv.includes('--no-parties');
const subjects = !process.argv.includes('--no-subjects');
const digest = !process.argv.includes('--no-digest');
const skipDone = process.argv.includes('--skip-done');
const obligations = process.argv.includes('--obligations');

let after = null, versions = 0, errors = 0, sent = 0, typed = 0, withParties = 0;
const started = Date.now();
for (let round = 1; ; round++) {
  let data;
  try {
    const r = await fetch(`${BASE}/s/clauses/label-backfill`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ limit, after, parties, subjects, digest, obligations, skipDone }) });
    if (!r.ok) { console.log(`round ${round}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}; waiting 65 s`); await new Promise((f) => setTimeout(f, 65000)); continue; }
    data = await r.json();
  } catch (e) { console.log(`round ${round}: ${e.message}; waiting 30 s`); await new Promise((f) => setTimeout(f, 30000)); continue; }
  if (!data.processed) break;
  for (const x of data.results) {
    versions += 1;
    if (x.error) { errors += 1; console.log(`  FAIL ${x.fileName}: ${x.error}`); continue; }
    sent += x.sent ?? 0; typed += x.typed ?? 0; if (x.parties?.length) withParties += 1;
    console.log(`  ${x.fileName}: ${x.sent ?? 0} sent, ${x.typed ?? 0} typed, parties ${JSON.stringify(x.parties ?? [])}${x.intent ? `, ${x.intent}, digest ${x.digestSentences} sentences (${x.dropped} dropped), proposed ${JSON.stringify(x.proposed ?? [])}` : ''}${x.obligations !== undefined ? `, obligations ${x.obligations} (+${x.obligationDuplicates} dup)` : ''}`);
  }
  console.log(`round ${round}: ${versions} versions, ${Math.round((Date.now() - started) / 1000)} s`);
  after = data.cursor;
}
console.log(JSON.stringify({ versions, errors, clausesSent: sent, typesFilled: typed, versionsWithParties: withParties, seconds: Math.round((Date.now() - started) / 1000) }));
