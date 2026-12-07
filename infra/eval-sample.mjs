// Deterministic samples for the hand-graded evaluations in docs/eval-*.md, pulled from the workspace.
//   node infra/eval-sample.mjs labels      [--n 52] [--seed 7]   clauses the model labelled: heading, subject, summary, type
//   node infra/eval-sample.mjs auto        [--n 44] [--seed 23]  values auto-accepted into contracts, with the quote and clause
//   node infra/eval-sample.mjs obligations [--n 32] [--seed 23]  proposed obligations with the clause text they were read from
//   node infra/eval-sample.mjs rules                             headings per rule-assigned clause type (the rule audit)
// Grading stays a person's job; this only makes the sample the same for everyone. Writes markdown to stdout.
import fs from 'node:fs';
const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY = process.env.TWENTY_API_KEY ?? fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const [, , mode, ...rest] = process.argv;
const opt = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? Number(rest[i + 1]) : fallback; };
const gql = async (query) => {
  const r = await fetch(`${BASE}/graphql`, { method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
  const j = await r.json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300)); return j.data;
};
/** Every row of a connection (the server pages at 200). */
const all = async (name, args, fields) => {
  const rows = []; let after = null;
  for (;;) {
    const d = await gql(`{ ${name}(${args}, first: 200${after ? `, after: "${after}"` : ''}) { pageInfo { hasNextPage endCursor } edges { node { ${fields} } } } }`);
    rows.push(...d[name].edges.map((e) => e.node));
    if (!d[name].pageInfo.hasNextPage) return rows; after = d[name].pageInfo.endCursor;
  }
};
const sample = (rows, n, seed) => { let s = seed; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; const a = [...rows]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const table = (headers, rows) => [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

if (mode === 'labels') {
  const rows = await all('documentClauses', 'filter: { subjectSource: { eq: MODEL } }', 'id clausePath heading subject summary clauseType typeSource text documentVersion { name }');
  const picked = sample(rows, opt('n', 52), opt('seed', 7));
  console.log(`${picked.length} of ${rows.length} model-labelled clauses, seed ${opt('seed', 7)}\n`);
  console.log(table(['Document', '§', 'Heading', 'Subject', 'Type (source)', 'Summary', 'Text (first 160)'], picked.map((c) => [c.documentVersion?.name, c.clausePath, c.heading, c.subject, `${c.clauseType} (${c.typeSource})`, c.summary, (c.text ?? '').slice(0, 160)])));
} else if (mode === 'auto') {
  const rows = await all('extractionProposals', 'filter: { autoAccepted: { eq: true } }', 'contractField proposedValue currentValue confidence verification quote contract { name } documentClause { clausePath heading text }');
  const picked = sample(rows, opt('n', 44), opt('seed', 23));
  console.log(`${picked.length} of ${rows.length} auto-accepted values, seed ${opt('seed', 23)}\n`);
  console.log(table(['Contract', 'Field', 'Value', 'Was', 'Conf.', 'Verification', 'Quote', 'Clause', 'Clause text (first 200)'], picked.map((p) => [p.contract?.name, p.contractField, p.proposedValue, p.currentValue, p.confidence, p.verification, p.quote, p.documentClause ? `§${p.documentClause.clausePath} ${p.documentClause.heading ?? ''}` : '', (p.documentClause?.text ?? '').slice(0, 200)])));
} else if (mode === 'obligations') {
  const rows = await all('obligations', 'filter: { proposed: { eq: true } }', 'name kind obligor obligee trigger confidence contract { name } documentClause { clausePath heading text }');
  const picked = sample(rows, opt('n', 32), opt('seed', 23));
  console.log(`${picked.length} of ${rows.length} proposed obligations, seed ${opt('seed', 23)}\n`);
  console.log(table(['Contract', 'Duty', 'Kind', 'Obligor', 'Trigger', 'Conf.', 'Clause', 'Clause text (first 240)'], picked.map((o) => [o.contract?.name, o.name, o.kind, o.obligor, o.trigger, o.confidence, o.documentClause ? `§${o.documentClause.clausePath} ${o.documentClause.heading ?? ''}` : '', (o.documentClause?.text ?? '').slice(0, 240)])));
} else if (mode === 'rules') {
  const rows = await all('documentClauses', 'filter: { typeSource: { eq: RULES }, clauseType: { neq: OTHER }, heading: { like: "_%" } }', 'heading clauseType');
  const norm = (h) => h.replace(/\s+/g, ' ').replace(/[.:;]+$/, '').trim().toLowerCase();
  const byType = new Map();
  for (const r of rows) { const m = byType.get(r.clauseType) ?? new Map(); m.set(norm(r.heading), (m.get(norm(r.heading)) ?? 0) + 1); byType.set(r.clauseType, m); }
  for (const [type, m] of [...byType.entries()].sort()) { console.log(`\n## ${type} (${[...m.values()].reduce((a, b) => a + b, 0)} clauses, ${m.size} distinct headings)\n`); console.log([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([h, n]) => `- ${n} × ${h}`).join('\n')); }
} else {
  console.error('usage: node infra/eval-sample.mjs labels|auto|obligations|rules [--n N] [--seed S]'); process.exit(2);
}
