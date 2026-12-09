#!/usr/bin/env node
/**
 * Derives the expected record sets of docs/private/mcp-eval-tasks.md from the live workspace and writes them to
 * docs/private/mcp-eval-expected.json. With --check it diffs the counts against the committed file and exits 1
 * when the corpus has moved, so a trial never runs against ground truth that is no longer true.
 *
 *   TWENTY_URL=http://localhost:2020 TWENTY_API_KEY=<admin key> node infra/mcp-eval-freeze.mjs [--check]
 */
import fs from 'node:fs';

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2020';
const KEY =
  process.env.TWENTY_API_KEY ??
  fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const OUT = new URL('../docs/private/mcp-eval-expected.json', import.meta.url);
const CHECK = process.argv.includes('--check');
const TODAY = process.env.AS_OF ?? new Date().toISOString().slice(0, 10);

const gql = async (query) => {
  const r = await (
    await fetch(`${BASE}/graphql`, {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    })
  ).json();
  if (r.errors) throw new Error(r.errors[0].message.slice(0, 200));
  return r.data;
};
const list = async (plural, fields, filter = '') => {
  const out = [];
  for (let after = ''; ; ) {
    const d = await gql(
      `{ ${plural}(first: 200${filter ? `, filter: ${filter}` : ''}${after ? `, after: "${after}"` : ''}) { edges { node { ${fields} } } pageInfo { hasNextPage endCursor } } }`,
    );
    out.push(...d[plural].edges.map((e) => e.node));
    if (!d[plural].pageInfo.hasNextPage) break;
    after = d[plural].pageInfo.endCursor;
  }
  return out;
};
const count = async (plural, filter = '') =>
  (await gql(`{ ${plural}(first: 1${filter ? `, filter: ${filter}` : ''}) { totalCount } }`))[plural].totalCount;
const byKey = (rows, key) =>
  Object.fromEntries(
    Object.entries(
      rows.reduce((acc, r) => ((acc[key(r) ?? 'UNKNOWN'] = (acc[key(r) ?? 'UNKNOWN'] ?? 0) + 1), acc), {}),
    ).sort(),
  );

const contracts = await list(
  'contracts',
  'id name status contractType effectiveDate endDate noticePeriodDays autoRenew value { amountMicros currencyCode } counterparty { id name }',
);
const versions = await list('documentVersions', 'id contractId versionNumber documentIntent clauseCount clauseCoverage');
const LIVE = new Set(['SIGNED', 'ACTIVE', 'EXPIRING', 'RENEWED']);
const live = contracts.filter((c) => LIVE.has(c.status));

// Both spellings: Plug Power's documents say "change of control", DocuSign's "change in control".
const cocSubject = await list(
  'documentClauses',
  'id contractId documentVersionId clauseType subject heading contract { name }',
  '{ or: [ { subject: { ilike: "%change of control%" } }, { subject: { ilike: "%change in control%" } } ] }',
);
const cocText = await count('documentClauses', '{ or: [ { text: { ilike: "%change of control%" } }, { text: { ilike: "%change in control%" } } ] }');
// The broad set: any clause whose text, heading or subject carries either spelling of the concept. Answers that
// reach beyond the subject-labelled clauses are scored against this, not penalised.
const cocAny = await list(
  'documentClauses',
  'id contractId contract { name }',
  '{ or: [ { text: { ilike: "%change of control%" } }, { text: { ilike: "%change in control%" } }, { heading: { ilike: "%change of control%" } }, { heading: { ilike: "%change in control%" } }, { subject: { ilike: "%change of control%" } }, { subject: { ilike: "%change in control%" } } ] }',
);
const cocHeading = await count('documentClauses', '{ or: [ { heading: { ilike: "%change of control%" } }, { heading: { ilike: "%change in control%" } } ] }');

const money = contracts.reduce(
  (acc, c) => {
    const m = c.value?.amountMicros;
    if (!m || Number(m) === 0) return (acc.withoutValue += 1), acc;
    const cur = c.value.currencyCode ?? 'UNKNOWN';
    acc.byCurrency[cur] ??= { contracts: 0, micros: 0n };
    acc.byCurrency[cur].contracts += 1;
    acc.byCurrency[cur].micros += BigInt(Math.trunc(Number(m)));
    return acc;
  },
  { byCurrency: {}, withoutValue: 0 },
);
const toMajor = (micros) => `${micros / 1_000_000n}.${String((micros % 1_000_000n) / 10_000n).padStart(2, '0')}`;

// T3 counterparty: configurable; DocuSign's landlord by default (set EVAL_T3_PATTERN to change).
const t3 = new RegExp(process.env.EVAL_T3_PATTERN ?? 'Columbia REIT|221 Main', 'i');
const ge = contracts.filter((c) => t3.test(c.counterparty?.name ?? ''));
const geEntities = [...new Map(ge.map((c) => [c.counterparty.id, c.counterparty.name])).entries()].map(([id, name]) => ({
  id,
  name,
  contracts: ge.filter((c) => c.counterparty.id === id).length,
}));

const loan = contracts
  .filter((c) => new RegExp(process.env.EVAL_T4_PATTERN ?? 'credit agreement', 'i').test(c.name))
  .map((c) => ({
    id: c.id,
    name: c.name,
    effectiveDate: c.effectiveDate,
    intent: versions.find((v) => v.contractId === c.id)?.documentIntent ?? null,
  }))
  .sort((a, b) => String(a.effectiveDate).localeCompare(String(b.effectiveDate)));

const expected = {
  frozenAt: new Date().toISOString(),
  asOf: TODAY,
  corpus: {
    contracts: contracts.length,
    byStatus: byKey(contracts, (c) => c.status),
    versions: versions.length,
    byIntent: byKey(versions, (v) => v.documentIntent),
    clauses: await count('documentClauses'),
    facts: await count('documentEntities'),
    obligations: await count('obligations'),
    obligationsProposed: await count('obligations', '{ proposed: { eq: true } }'),
    proposals: await count('extractionProposals'),
    proposalsOpen: await count('extractionProposals', '{ status: { eq: PROPOSED } }'),
    approvals: await count('approvals'),
    versionsUnindexed: versions.filter((v) => !v.clauseCount).length,
    versionsBlockSegmented: versions.filter((v) => v.clauseCoverage !== null && v.clauseCoverage < 0.98).length,
    versionsOver200: versions.filter((v) => (v.clauseCount ?? 0) > 200).length,
    contractsWithTwoVersions: Object.values(byKey(versions, (v) => v.contractId)).filter((n) => n > 1).length,
  },
  T1: {
    live: live.length,
    liveWithEndDate: live.filter((c) => c.endDate).length,
    liveWithoutEndDate: live.filter((c) => !c.endDate).length,
    contractsWithEndDate: contracts.filter((c) => c.endDate).length,
    contractsWithNoticePeriod: contracts.filter((c) => c.noticePeriodDays > 0).length,
    autoRenew: contracts.filter((c) => c.autoRenew).length,
    defective: live
      .filter((c) => c.endDate && c.effectiveDate && c.endDate < c.effectiveDate)
      .map((c) => ({ id: c.id, name: c.name, effectiveDate: c.effectiveDate, endDate: c.endDate })),
  },
  T2: {
    subjectClauses: cocSubject.length,
    subjectContracts: new Set(cocSubject.map((c) => c.contractId)).size,
    subjectClauseIds: cocSubject.map((c) => c.id).sort(),
    subjectContractIds: [...new Set(cocSubject.map((c) => c.contractId))].sort(),
    subjectContracts: [...new Map(cocSubject.map((c) => [c.contractId, { id: c.contractId, name: c.contract?.name ?? '' }])).values()].sort((a, b) => a.id.localeCompare(b.id)),
    subjectTypeCounts: byKey(cocSubject, (c) => c.clauseType),
    headingClauses: cocHeading,
    textClauses: cocText,
    anyClauses: cocAny.length,
    anyContractIds: [...new Set(cocAny.map((c) => c.contractId))].sort(),
    anyContracts: [...new Map(cocAny.map((c) => [c.contractId, { id: c.contractId, name: c.contract?.name ?? '' }])).values()].sort((a, b) => a.id.localeCompare(b.id)),
  },
  T3: { geEntities: geEntities.sort((a, b) => b.contracts - a.contracts) },
  T4: { chain: loan },
  T7: {
    targets: contracts
      .filter((c) => new RegExp(process.env.EVAL_T7_PATTERN ?? 'share purchase|seal|springcm', 'i').test(c.name))
      .map((c) => ({ id: c.id, name: c.name, status: c.status, effectiveDate: c.effectiveDate })),
  },
  T5: {
    byCurrency: Object.fromEntries(
      Object.entries(money.byCurrency).map(([k, v]) => [k, { contracts: v.contracts, total: toMajor(v.micros) }]),
    ),
    withoutValue: money.withoutValue,
    activeWithValue: contracts.filter((c) => c.status === 'ACTIVE' && c.value?.amountMicros && Number(c.value.amountMicros) !== 0).length,
  },
};

if (CHECK) {
  const committed = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const flat = (o, p = '') =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, JSON.stringify(v)]],
    );
  const a = Object.fromEntries(flat(committed));
  const b = Object.fromEntries(flat(expected));
  const drift = Object.keys({ ...a, ...b }).filter((k) => !k.startsWith('frozenAt') && !k.startsWith('asOf') && a[k] !== b[k]);
  if (drift.length) {
    console.error('The corpus has moved since the freeze:');
    for (const k of drift) console.error(`  ${k}: ${a[k]} -> ${b[k]}`);
    process.exit(1);
  }
  console.log('corpus matches the frozen expectations');
} else {
  fs.writeFileSync(OUT, `${JSON.stringify(expected, null, 2)}\n`);
  console.log(`wrote ${OUT.pathname}`);
  console.log(JSON.stringify({ corpus: expected.corpus, T1: { ...expected.T1, defective: expected.T1.defective.length }, T2: { ...expected.T2, subjectClauseIds: expected.T2.subjectClauseIds.length }, T5: expected.T5 }, null, 1));
}
