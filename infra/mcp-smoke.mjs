#!/usr/bin/env node
/**
 * Drives the MCP adapter over stdio the way a host would and walks the Phase 1 research tasks against a live
 * workspace, printing one line per call: tool, outcome, bytes, ms. No model involved: this proves the protocol,
 * the routes and the envelopes, and gives the payload sizes the eval compares.
 *
 *   TWENTY_URL=http://localhost:2020 TWENTY_TOKEN=<member token or key> node infra/mcp-smoke.mjs
 *   TWENTY_URL=... TWENTY_EMAIL=... TWENTY_PASSWORD=... node infra/mcp-smoke.mjs
 */
import { Client } from '../apps/clm-mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../apps/clm-mcp/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const adapter = resolve(here, '../apps/clm-mcp/dist/index.js');
const env = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => /^(TWENTY_|CLM_MCP_|PATH$|HOME$)/.test(k)),
);
if (!env.TWENTY_URL) {
  console.error('TWENTY_URL is required (and TWENTY_TOKEN or TWENTY_EMAIL/TWENTY_PASSWORD)');
  process.exit(2);
}

const transport = new StdioClientTransport({ command: process.execPath, args: [adapter], env, stderr: 'pipe' });
const client = new Client({ name: 'mcp-smoke', version: '0' });
await client.connect(transport);
transport.stderr?.on('data', (d) => process.env.SMOKE_VERBOSE && process.stderr.write(d));

const rows = [];
const call = async (name, args, label = '') => {
  const started = Date.now();
  const result = await client.callTool({ name, arguments: args });
  const text = result.content?.find((c) => c.type === 'text')?.text ?? '';
  const payload = result.structuredContent ?? (text ? JSON.parse(text) : null);
  rows.push({
    step: label || name,
    tool: name,
    outcome: result.isError ? payload?.error?.code ?? 'error' : 'ok',
    bytes: Buffer.byteLength(text),
    ms: Date.now() - started,
    returned: payload?.returned ?? null,
    total: payload?.total ?? null,
    complete: payload?.complete ?? null,
  });
  return payload;
};

const connectBytes = Buffer.byteLength(JSON.stringify((await client.listTools()).tools));
const instructions = client.getInstructions?.() ?? '';
console.log(`catalog ${connectBytes} bytes, instructions ${instructions.length} chars`);

// Orientation, then the five research tasks of docs/private/mcp-eval-tasks.md.
const snap = await call('portfolio_snapshot', {}, 'orient');
const sample = snap?.sample_contracts?.[0];

// T1 renewals
const renewals = await call('get_renewals', { window_days: 90 }, 'T1 renewals 90d');

// T2 change of control: subject first, then phrase, paging once
const coc = await call('search_clauses', { subject: 'change of control', limit: 20 }, 'T2 subject p1');
if (coc?.next_cursor) await call('search_clauses', { subject: 'change of control', limit: 20, cursor: coc.next_cursor }, 'T2 subject p2');
const phrase = await call('search_clauses', { query: 'change of control', limit: 20 }, 'T2 phrase p1');
const evidenceIds = (coc?.items ?? []).slice(0, 3).map((h) => h.clause_id);
if (evidenceIds.length) await call('get_clause_evidence', { clause_ids: evidenceIds }, 'T2 evidence x3');

// T3 GE exposure: resolve by name, then per entity
const ge = await call('search_contracts', { query: 'GE', limit: 50 }, 'T3 search GE');
const counterparties = [...new Set((ge?.items ?? []).map((i) => i.counterparty?.id).filter(Boolean))];
rows.push({ step: 'T3 distinct counterparties', tool: '-', outcome: String(counterparties.length), bytes: 0, ms: 0 });
if (counterparties[0]) await call('search_contracts', { counterparty_id: counterparties[0], limit: 50 }, 'T3 by counterparty');

// T4 amendment chain: Loan and Security Agreement
const loan = await call('search_contracts', { query: 'loan security agreement', limit: 50, order_by: 'effective_date' }, 'T4 chain search');
const first = loan?.items?.[0];
if (first) {
  await call('get_contract', { contract_id: first.id, include: ['versions', 'deadlines', 'actions'] }, 'T4 get primary');
  await call('search_clauses', { contract_id: first.id, clause_types: ['TERMINATION'], limit: 20 }, 'T4 termination clauses');
}

// T5 value by currency comes from the snapshot; also the cold-start read
if (sample) await call('get_contract', { contract_id: sample.id }, 'T7 cold start summary');

// Degraded: a cursor for another query, a bad id
if (coc?.next_cursor) await call('search_clauses', { subject: 'exclusivity', cursor: coc.next_cursor }, 'T6 foreign cursor');
await call('get_contract', { contract_id: '00000000-0000-4000-8000-000000000000' }, 'T6 unknown id');

console.table(rows);
const ok = rows.filter((r) => r.tool !== '-');
console.log(`calls ${ok.length}, bytes ${ok.reduce((a, r) => a + r.bytes, 0)}, snapshot bytes ${rows[0].bytes}, renewals warnings ${renewals?.warnings?.length ?? '?'}, phrase total ${phrase?.total ?? '?'}, subject total ${coc?.total ?? '?'}`);
await client.close();
