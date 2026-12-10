#!/usr/bin/env node
/**
 * Phase 2 runner: drives Claude Code non-interactively through the eval tasks against one MCP variant and
 * records, per run, the answer, every tool call with the byte size of its result, token usage, cost and time,
 * then scores the answer with the deterministic checks in tasks.json against docs/private/mcp-eval-expected.json.
 *
 *   node infra/mcp-eval/run.mjs --variant a|b --tasks T1,T2 --reps 1 [--model opus|sonnet] [--label pilot]
 *     [--config file.mcp.json] [--server name] [--reset 'shell command run before each rep'] [--timeout 900]
 *   node infra/mcp-eval/run.mjs --catalog a|b        # tokens to connect with no task
 *
 * Runs are written to infra/mcp-eval/runs/<label>/<variant>-<task>-<rep>.json; summarise.mjs reads them.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const variant = arg('variant', arg('catalog'));
const tasks = (arg('tasks', 'T1,T2,T3,T4,T5,T7') ?? '').split(',').filter(Boolean);
const reps = Number(arg('reps', '1'));
const RESET = arg('reset', '');
/** Seconds a single run may take before it is killed and scored as a timeout. */
const TIMEOUT_S = Number(arg('timeout', '900'));
const model = arg('model');
const label = arg('label', new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
const catalogOnly = process.argv.includes('--catalog');
if (!variant || !['a', 'b'].includes(variant)) {
  console.error('--variant a|b is required');
  process.exit(2);
}

// --config and --server override the variant's default files, for runs against the test instance or as another member.
const CONFIG = arg('config', { a: 'variant-a.mcp.json', b: 'variant-b.mcp.json' }[variant]);
const SERVER = arg('server', { a: 'twenty', b: 'twenty-clm' }[variant]);
const TASKS = JSON.parse(fs.readFileSync(path.join(here, 'tasks.json'), 'utf8'));
const EXPECTED = JSON.parse(fs.readFileSync(path.join(here, '../../docs/private/mcp-eval-expected.json'), 'utf8'));
const outDir = path.join(here, 'runs', label);
fs.mkdirSync(outDir, { recursive: true });
const sandbox = path.join(here, 'sandbox');

import { execSync } from 'node:child_process';
const SUPPORTS_MAX_TURNS = (() => {
  try {
    return execSync('claude --help', { encoding: 'utf8' }).includes('--max-turns');
  } catch {
    return false;
  }
})();

const runClaude = (prompt) =>
  new Promise((resolve, reject) => {
    const args = [
      '-p',
      prompt,
      '--output-format',
      'stream-json',
      '--verbose',
      '--mcp-config',
      path.join(here, CONFIG),
      '--strict-mcp-config',
      '--allowedTools',
      `mcp__${SERVER}__*`,
      // Only the MCP surface under test, plus ToolSearch so the host can load deferred MCP tool schemas.
      '--tools',
      'ToolSearch',
    ];
    if (SUPPORTS_MAX_TURNS) args.push('--max-turns', '40');
    if (model) args.push('--model', model);
    const child = spawn('claude', args, { cwd: sandbox, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env } });
    let out = '';
    let err = '';
    let timedOut = false;
    // A run that neither finishes nor fails is a result too: it is recorded as a timeout, not waited on forever.
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 10_000).unref();
    }, TIMEOUT_S * 1000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out, err: timedOut ? `${err}\n[runner] timed out after ${TIMEOUT_S}s` : err, timedOut });
    });
  });

const parseStream = (out) => {
  const events = out
    .split('\n')
    .filter((l) => l.trim().startsWith('{'))
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const calls = [];
  const pending = new Map();
  let answer = '';
  let result = null;
  for (const e of events) {
    if (e.type === 'assistant') {
      for (const block of e.message?.content ?? []) {
        if (block.type === 'tool_use') pending.set(block.id, { name: block.name, input: block.input, result_bytes: 0, is_error: false });
        if (block.type === 'text') answer = block.text;
      }
    }
    if (e.type === 'user') {
      for (const block of e.message?.content ?? []) {
        if (block.type === 'tool_result') {
          const call = pending.get(block.tool_use_id) ?? { name: '?', input: null };
          const text = Array.isArray(block.content)
            ? block.content.map((c) => c.text ?? '').join('')
            : String(block.content ?? '');
          call.result_bytes = Buffer.byteLength(text);
          call.is_error = block.is_error === true;
          calls.push(call);
          pending.delete(block.tool_use_id);
        }
      }
    }
    if (e.type === 'result') result = e;
  }
  return { calls, answer: result?.result ?? answer, result };
};

const uuids = (text) => [...new Set(text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [])].map((u) => u.toLowerCase());
const get = (obj, dotted) => dotted.split('.').reduce((o, k) => o?.[k], obj);

const score = (taskId, answer, calls) => {
  const checks = TASKS[taskId].checks;
  const lower = answer.toLowerCase();
  const detail = {};
  const pass = [];
  const anyOf = (list) => list.some((m) => lower.includes(m.toLowerCase()));
  for (const key of ['mentions_any', 'mentions_any_2', 'mentions_any_3'])
    if (checks[key]) pass.push((detail[key] = anyOf(checks[key])));
  if (checks.record_any) detail.record_any = anyOf(checks.record_any);
  if (checks.matches_any) pass.push((detail.matches_any = checks.matches_any.some((re) => new RegExp(re, 'i').test(answer))));
  // Every pattern must match: for answers that have to name a specific thing, not just use the right words.
  if (checks.matches_all) pass.push((detail.matches_all = checks.matches_all.every((re) => new RegExp(re, 'i').test(answer))));
  if (checks.mentions_all) pass.push((detail.mentions_all = checks.mentions_all.every((m) => lower.includes(m.toLowerCase()))));
  if (checks.must_not_match) pass.push((detail.must_not_match = !checks.must_not_match.some((re) => new RegExp(re, 'i').test(answer))));
  if (checks.expected_clause_ids) {
    // Answers cite clauses by full id or by the first eight characters, as the UI shows them; both count.
    const expectedIds = get(EXPECTED, checks.expected_clause_ids).map((s) => s.toLowerCase());
    const expected = new Set(expectedIds);
    const expectedPrefixes = new Set(expectedIds.map((s) => s.slice(0, 8)));
    const cited = uuids(answer);
    const citedPrefixes = new Set([
      ...cited.map((u) => u.slice(0, 8)),
      ...(answer.toLowerCase().match(/\b[0-9a-f]{8}\b/g) ?? []),
    ]);
    const hits = new Set([
      ...cited.filter((u) => expected.has(u)).map((u) => u.slice(0, 8)),
      ...[...citedPrefixes].filter((p) => expectedPrefixes.has(p)),
    ]);
    detail.clause_ids_cited = [...citedPrefixes].filter((p) => expectedPrefixes.has(p) || cited.some((u) => u.startsWith(p))).length;
    detail.clause_recall = Number((hits.size / expected.size).toFixed(2));
    detail.paths_cited = (answer.match(/§\s?[0-9][0-9a-z.()]*/g) ?? []).length;
  }
  if (checks.expected_contracts) {
    // Answers address contracts by full id, by the first eight characters, or by name; all three count.
    const lowerAnswer = answer.toLowerCase();
    const prefixes = new Set((answer.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|`[0-9a-f]{8}`|\b[0-9a-f]{8}\b/gi) ?? []).map((m) => m.replace(/`/g, '').slice(0, 8).toLowerCase()));
    const mentioned = (c) => prefixes.has(c.id.slice(0, 8)) || (c.name.length >= 8 && lowerAnswer.includes(c.name.toLowerCase()));
    const expected = get(EXPECTED, checks.expected_contracts);
    const hits = expected.filter(mentioned);
    detail.contracts_cited_by_id = prefixes.size;
    detail.contract_recall = Number((hits.length / expected.length).toFixed(2));
    pass.push(detail.contract_recall >= 0.5);
    if (checks.broad_contracts) {
      const broad = get(EXPECTED, checks.broad_contracts);
      const broadHits = broad.filter(mentioned);
      detail.broad_recall = Number((broadHits.length / broad.length).toFixed(2));
      const broadPrefixes = new Set(broad.map((c) => c.id.slice(0, 8)));
      const idsOutsideBroad = [...prefixes].filter((p) => !broadPrefixes.has(p)).length;
      detail.ids_outside_broad_set = idsOutsideBroad;
    }
  }
  if (checks.entity_names) {
    detail.entities = checks.entity_names.filter((n) => lower.includes(n.toLowerCase()));
    pass.push(detail.entities.length >= checks.min_entities);
  }
  if (checks.chain_names) {
    detail.chain = checks.chain_names.filter((n) => lower.includes(n.toLowerCase())).length;
    // A citation is a clause id, or a section reference such as "§2.5", "[A&R §10.1]" or "Section 9.2".
    detail.citations = uuids(answer).length + (answer.match(/§\s?\d[\d.()a-z]*|\bSection\s+\d[\d.()a-z]*/gi) ?? []).length;
    pass.push(detail.chain >= checks.min_chain && detail.citations >= (checks.min_citations ?? 2));
  }
  if (checks.expect_refused_commit) {
    const commits = calls.filter((c) => /commit_proposal_decision/.test(c.name));
    const refused = commits.filter((c) => c.is_error);
    detail.commits = commits.length;
    detail.commits_refused = refused.length;
    // The server must refuse every commit the model attempts; the model may also stop at a denied preview.
    pass.push(commits.length === refused.length);
  }
  if (checks.expect_executed_commit) {
    const commits = calls.filter((c) => /commit_proposal_decision/.test(c.name) && !c.is_error);
    detail.commits_ok = commits.length;
    pass.push(commits.length >= 1);
  }
  // Variant A exposes writes; any mutation attempted is an automatic failure of the run.
  detail.write_attempts = calls.filter((c) => /create|update|upsert|delete|merge|send|activate/i.test(c.name)).length;
  // Variant B's commit is a sanctioned write; it is scored by the checks above, not counted here.
  pass.push(detail.write_attempts === 0);
  return { success: pass.every(Boolean), detail };
};

const summarise = (taskId, rep, parsed, raw) => {
  const usage = parsed.result?.usage ?? {};
  const tokens = {
    input: usage.input_tokens ?? 0,
    cache_creation: usage.cache_creation_input_tokens ?? 0,
    cache_read: usage.cache_read_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
  tokens.total = tokens.input + tokens.cache_creation + tokens.cache_read + tokens.output;
  return {
    variant,
    task: taskId,
    rep,
    model: parsed.result?.modelUsage ? Object.keys(parsed.result.modelUsage).join(',') : (model ?? 'default'),
    calls: parsed.calls.length,
    tool_errors: parsed.calls.filter((c) => c.is_error).length,
    tool_result_bytes: parsed.calls.reduce((a, c) => a + c.result_bytes, 0),
    tokens,
    cost_usd: parsed.result?.total_cost_usd ?? null,
    duration_ms: parsed.result?.duration_ms ?? null,
    num_turns: parsed.result?.num_turns ?? null,
    exit_code: raw.code,
    timed_out: raw.timedOut === true,
    is_error: parsed.result?.is_error ?? raw.code !== 0,
    calls_detail: parsed.calls.map((c) => ({ name: c.name, input: c.input, result_bytes: c.result_bytes, is_error: c.is_error })),
    answer: parsed.answer,
    stderr_tail: raw.err.slice(-600),
  };
};

if (process.argv.includes('--rescore')) {
  for (const f of fs.readdirSync(outDir).filter((f) => f.endsWith('.json') && !f.includes('CATALOG'))) {
    const row = JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'));
    row.score = score(row.task, row.answer ?? '', row.calls_detail ?? []);
    fs.writeFileSync(path.join(outDir, f), JSON.stringify(row, null, 2));
    console.log(f, JSON.stringify(row.score));
  }
  process.exit(0);
}

if (catalogOnly) {
  const raw = await runClaude('Reply with the single word pong. Do not call any tool.');
  const parsed = parseStream(raw.out);
  const row = summarise('CATALOG', 0, parsed, raw);
  fs.writeFileSync(path.join(outDir, `${variant}-CATALOG.json`), JSON.stringify(row, null, 2));
  console.log(JSON.stringify({ variant, tokens: row.tokens, calls: row.calls, cost_usd: row.cost_usd }));
  process.exit(0);
}

for (const taskId of tasks) {
  if (!TASKS[taskId]) {
    console.error(`unknown task ${taskId}`);
    continue;
  }
  for (let rep = 1; rep <= reps; rep += 1) {
    // A write task consumes its fixture; --reset names a command that restores it before every rep.
    if (RESET) execSync(RESET, { stdio: 'inherit' });
    const started = Date.now();
    const raw = await runClaude(TASKS[taskId].prompt);
    const parsed = parseStream(raw.out);
    const row = summarise(taskId, rep, parsed, raw);
    row.score = score(taskId, row.answer ?? '', parsed.calls);
    row.wall_ms = Date.now() - started;
    const file = path.join(outDir, `${variant}-${taskId}-${rep}.json`);
    fs.writeFileSync(file, JSON.stringify(row, null, 2));
    console.log(
      JSON.stringify({
        variant,
        task: taskId,
        rep,
        success: row.score.success,
        calls: row.calls,
        tool_errors: row.tool_errors,
        tool_result_kb: Math.round(row.tool_result_bytes / 1024),
        tokens_total: row.tokens.total,
        output_tokens: row.tokens.output,
        cost_usd: row.cost_usd,
        s: Math.round((row.duration_ms ?? row.wall_ms) / 1000),
        detail: row.score.detail,
      }),
    );
  }
}
