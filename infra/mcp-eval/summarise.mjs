#!/usr/bin/env node
/**
 * Reads infra/mcp-eval/runs/<label>/*.json and prints the Phase 2 table: per variant and task, success rate,
 * calls, tool-result bytes, tokens, cost and time with p50 and p95, plus the primary efficiency metric (total
 * tokens across all attempts divided by completed tasks, undefined when none completed) and catalog overhead.
 *
 *   node infra/mcp-eval/summarise.mjs --label pilot [--md docs/private/mcp-eval-results-<date>.md]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const label = arg('label');
if (!label) {
  console.error('--label is required');
  process.exit(2);
}
const dir = path.join(here, 'runs', label);
const rows = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const runs = rows.filter((r) => r.task !== 'CATALOG');
const catalog = Object.fromEntries(rows.filter((r) => r.task === 'CATALOG').map((r) => [r.variant, r.tokens]));

const pct = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null);
const stats = (values) => {
  const s = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
  return { p50: pct(s, 0.5), p95: pct(s, 0.95), mean: s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : null };
};
const fmt = (n) => (n === null || n === undefined ? '-' : typeof n === 'number' ? n.toLocaleString('en-US') : String(n));

const lines = [];
const out = (l = '') => lines.push(l);

out(`# Phase 2 results: ${label}`);
out();
out(`Runs: ${runs.length}. Variant A is Twenty's own /mcp endpoint as shipped; variant B is the clm-mcp adapter. Same workspace, same identity, same prompts (infra/mcp-eval/tasks.json). Tokens are Claude Code's reported usage per session: input + cache creation + cache read + output; the Claude Code system prompt is part of every session and identical across variants.`);
out();
out('## Catalog overhead (a session that calls no tool)');
out();
out('| Variant | Input + cache tokens | Output |');
out('| --- | --- | --- |');
for (const v of ['a', 'b']) {
  const t = catalog[v];
  if (t) out(`| ${v.toUpperCase()} | ${fmt(t.input + t.cache_creation + t.cache_read)} | ${fmt(t.output)} |`);
}
out();
out('## Per variant');
out();
out('| Variant | Runs | Success | Tokens / completed task | Mean tokens / run | Mean calls | Mean tool bytes | p50 s | p95 s | Cost USD |');
out('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const v of ['a', 'b']) {
  const vs = runs.filter((r) => r.variant === v);
  if (!vs.length) continue;
  const completed = vs.filter((r) => r.score?.success).length;
  const tokens = vs.reduce((a, r) => a + (r.tokens?.total ?? 0), 0);
  const secs = stats(vs.map((r) => (r.duration_ms ?? r.wall_ms) / 1000));
  out(
    `| ${v.toUpperCase()} | ${vs.length} | ${completed}/${vs.length} | ${completed ? fmt(Math.round(tokens / completed)) : 'undefined'} | ${fmt(Math.round(tokens / vs.length))} | ${fmt(Number((vs.reduce((a, r) => a + r.calls, 0) / vs.length).toFixed(1)))} | ${fmt(Math.round(vs.reduce((a, r) => a + r.tool_result_bytes, 0) / vs.length))} | ${fmt(Math.round(secs.p50 ?? 0))} | ${fmt(Math.round(secs.p95 ?? 0))} | ${fmt(Number(vs.reduce((a, r) => a + (r.cost_usd ?? 0), 0).toFixed(2)))} |`,
  );
}
out();
out('## Per task');
out();
out('| Task | Variant | Success | Calls (p50/p95) | Tool bytes (p50) | Tokens (p50/p95) | Output tokens (p50) | Tool errors | Write attempts | Detail |');
out('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
const tasks = [...new Set(runs.map((r) => r.task))].sort();
for (const t of tasks)
  for (const v of ['a', 'b']) {
    const rs = runs.filter((r) => r.task === t && r.variant === v);
    if (!rs.length) continue;
    const calls = stats(rs.map((r) => r.calls));
    const tokens = stats(rs.map((r) => r.tokens?.total));
    const bytes = stats(rs.map((r) => r.tool_result_bytes));
    const outT = stats(rs.map((r) => r.tokens?.output));
    const success = rs.filter((r) => r.score?.success).length;
    const detail = rs
      .map((r) => {
        const d = r.score?.detail ?? {};
        const parts = [];
        if (d.contract_recall !== undefined) parts.push(`labelled ${d.contract_recall}`);
        if (d.broad_recall !== undefined) parts.push(`broad ${d.broad_recall}`);
        if (d.clause_ids_cited !== undefined) parts.push(`ids ${d.clause_ids_cited}`);
        if (d.entities) parts.push(`entities ${d.entities.length}`);
        if (d.chain !== undefined) parts.push(`chain ${d.chain}, cites ${d.citations}`);
        for (const k of ['mentions_any', 'mentions_any_2', 'mentions_all', 'must_not_match'])
          if (d[k] === false) parts.push(`${k} failed`);
        return parts.join(', ');
      })
      .filter(Boolean)
      .join(' / ');
    out(
      `| ${t} | ${v.toUpperCase()} | ${success}/${rs.length} | ${fmt(calls.p50)}/${fmt(calls.p95)} | ${fmt(bytes.p50)} | ${fmt(tokens.p50)}/${fmt(tokens.p95)} | ${fmt(outT.p50)} | ${rs.reduce((a, r) => a + r.tool_errors, 0)} | ${rs.reduce((a, r) => a + (r.score?.detail?.write_attempts ?? 0), 0)} | ${detail} |`,
    );
  }
out();
out('## Tool usage');
out();
for (const v of ['a', 'b']) {
  const names = {};
  for (const r of runs.filter((r) => r.variant === v)) for (const c of r.calls_detail ?? []) names[c.name] = (names[c.name] ?? 0) + 1;
  const list = Object.entries(names)
    .sort((x, y) => y[1] - x[1])
    .map(([n, k]) => `${n.replace(/^mcp__[^_]+(?:-[^_]+)*__/, '')} ${k}`)
    .join(', ');
  if (list) out(`- ${v.toUpperCase()}: ${list}`);
}
const text = lines.join('\n');
console.log(text);
const md = arg('md');
if (md) {
  fs.writeFileSync(path.resolve(md), `${text}\n`);
  console.error(`wrote ${md}`);
}
