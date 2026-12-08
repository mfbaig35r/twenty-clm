#!/usr/bin/env node
/**
 * Seeds the six dated contracts of docs/private/mcp-eval-tasks.md (T1, seeded variant) on the TEST instance
 * only, matching contracts by name and effective date, idempotently. Refuses any URL other than :2021 unless
 * --i-mean-it is passed, because the dev repository's dates are evidence and must not be invented.
 *
 *   TWENTY_URL=http://localhost:2021 TWENTY_API_KEY=<admin key> node infra/mcp-eval-seed-dates.mjs
 */
import fs from 'node:fs';

const BASE = process.env.TWENTY_URL ?? 'http://localhost:2021';
if (!/:2021(\/|$)/.test(BASE) && !process.argv.includes('--i-mean-it')) {
  console.error(`Refusing to seed dates on ${BASE}: this script is for the test instance (:2021). Pass --i-mean-it to override.`);
  process.exit(2);
}
const KEY =
  process.env.TWENTY_API_KEY ??
  fs.readFileSync(new URL('../.twenty-test-api-key', import.meta.url), 'utf8').trim();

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

/** name, effectiveDate (to tell apart same-named contracts), endDate, noticePeriodDays, autoRenew, status */
const SEED = [
  ['Purchase and Sale Agreement', '2026-07-13', '2027-02-15', 60, false],
  ['Sublease Agreement', '2024-08-08', '2027-03-01', 90, true],
  ['Master Lease Agreement', '2021-05-14', '2027-01-31', 30, false],
  ['Purchase and Sale Agreement', '2026-02-26', '2027-06-30', 90, false],
  ['Registration Rights Agreement', '2018-11-02', '2027-02-28', null, false],
  ['Loan and Security Agreement', '2019-04-03', null, 60, false],
];

let changed = 0;
for (const [name, effective, end, notice, auto] of SEED) {
  const d = await gql(
    `{ contracts(first: 5, filter: { and: [{ name: { eq: ${JSON.stringify(name)} } }, { effectiveDate: { eq: "${effective}" } }] }) { edges { node { id name status endDate noticePeriodDays autoRenew } } } }`,
  );
  const rows = d.contracts.edges.map((e) => e.node);
  if (rows.length === 0) {
    console.warn(`not found: ${name} (${effective})`);
    continue;
  }
  const target = rows[0];
  const data = [
    `status: ACTIVE`,
    end ? `endDate: "${end}"` : 'endDate: null',
    notice ? `noticePeriodDays: ${notice}` : 'noticePeriodDays: null',
    `autoRenew: ${auto}`,
  ].join(', ');
  const same =
    target.status === 'ACTIVE' &&
    (target.endDate ?? null) === end &&
    (target.noticePeriodDays ?? null) === notice &&
    Boolean(target.autoRenew) === auto;
  if (same) {
    console.log(`unchanged: ${name} (${effective})`);
    continue;
  }
  await gql(`mutation { updateContract(id: "${target.id}", data: { ${data} }) { id } }`);
  changed += 1;
  console.log(`seeded: ${name} (${effective}) end=${end} notice=${notice} auto=${auto}`);
}
console.log(`${changed} contract${changed === 1 ? '' : 's'} changed on ${BASE}`);
