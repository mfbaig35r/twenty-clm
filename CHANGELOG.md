# Changelog

## Unreleased

- MCP adapter (`apps/clm-mcp`): a read-only MCP server with six tools over the app's routes (portfolio snapshot,
  contract search and detail, clause search and evidence, renewals), answering as the signed-in member. Every
  list carries an exact total, a signed cursor bound to the caller and the query, and a `complete` flag; every
  clause answer carries a coverage block so an empty result is never read as absence; errors are results with
  stable codes. Member sign-in through Twenty's login mutations with token refresh; API keys documented as
  carrying the app's role on routes.
- New routes: `/s/portfolio/snapshot`, `/s/contracts/search`, `/s/contracts/get` (lifecycle, phase and health
  with reasons, optional sections), `/s/renewals/upcoming` (deadlines computed on the server, unscheduled and
  defective contracts named).
- Clause routes extended: phrase matching across text, heading and subject, a subject filter, latest-version
  scope by default, cursors and totals, coverage; `clauses/get` takes up to ten ids and returns the version hash,
  intent and index state, facts with their origin, and optional neighbours. The workspace assistant's tool
  schemas keep their old fields.
- Eval scaffolding: `infra/mcp-eval-freeze.mjs` (expected sets from the live corpus, `--check` fails on drift),
  `infra/mcp-eval-seed-dates.mjs` (test instance only), `infra/mcp-smoke.mjs` (walks the research tasks through
  the adapter over stdio and prints bytes and latency per call).
- Upstream ask 11: publish an app's tool-triggered functions on the workspace MCP endpoint.
- MCP adapter writes: `preview_proposal_decision` and `commit_proposal_decision` over `/s/proposals/preview-decision`
  and `/s/proposals/commit-decision`. The preview writes nothing and mints a ten-minute token bound to the caller
  and the record versions; the commit re-checks everything and returns the audit event; a replay returns the
  same receipt. The adapter now tells a refused bearer apart from an outage after a 5xx.
- `/s/proposals/auto-accept` walks every page of open proposals (it read only the first 200) and reports `remaining`.
- Eval harness: `--config`, `--server` and `--reset` options; T6, T8 and T9 run against the test instance
  (`infra/mcp-eval/reset-write-fixture.sh` restores the write fixture before each rep).
- Testability: the clause passes, the event recorder and the model-call sink take the platform client (and the
  index service its bytes loader) as parameters; an in-memory fake client and a pipeline test run index, type,
  digest and diff end to end without a Twenty.
- Data safety: a contract with approvals, obligations or signature requests cannot be destroyed (RESTRICT); the
  health check warns when the signed bucket lacks a seven-year default retention; the Legal library navigation
  drops the four derived objects, which are reached from the contract record.
- Housekeeping: front components are `*.front-component.tsx` and list views `all-<plural>.ts` as the Twenty
  guidance prefers; the schema-snapshot script finds the generated client through the SDK's own constant; the
  snapshot is refreshed, so the enum casts it had forced are gone.
- Authorization: routes that change a contract, obligation, approval, template, company or person now write it
  with the caller's own client, so the role decides at the write and a refusal changes nothing; the empty-update
  probe stays only where a route acts on a record without writing it. The security matrix looks up the installed
  app id instead of carrying one.
- Review backlog: inbound email intake matches the sender's company by exact host and offers it as a candidate
  rather than linking it; the webhook signature covers the workspace id; both completion functions time out at
  their own 120 s limit with the limit on the event; the approval request acts on every selected record.
- Eval harness: a per-run timeout (`--timeout`, default 900 s; a killed run is scored as a timeout), and the
  renewals check scores the substance of an honest answer rather than one wording of it.
- Upstream ask 12: a refused bearer and the rate limit both answer 500.
- `resolve_counterparty` over `/s/counterparties/resolve`: every Company or Person a name could mean, how each
  matched (exact name, stripped key, document alias, near key, contains, domain label), its contracts, its possible
  duplicates and whether it is one of our own entities; resolution single, ambiguous or none, never a pick. Warns
  how many contracts record no counterparty at all.
- `get_obligations` over `/s/obligations/list`: obligations in due-date order with proposed and accepted kept
  apart (default accepted only), filters by contract, matter, kind, status, due window and overdue, a cursor, and a
  counts block with the accepted, proposed and overdue-accepted totals for the scope; warns when nothing is accepted.
- `POST /s/counterparties/link-parties` (administrators, dry run by default): contracts that record no
  counterparty are linked to the person or company their documents name on the other side, one natural person as
  the counterparty contact (a Person found by surname and initial or created), one company as the counterparty;
  our own entities, role words and blank forms are not parties, and several candidates are reported, never chosen.
  Each link is a `COUNTERPARTY_LINKED` audit event.
- `POST /s/clauses/recut` (administrators): re-cut indexed versions with the current segmenter, carrying the
  model's clause types and subjects where the text or span is the same, and moving every entity, proposal and
  obligation link onto the new clauses by text, path, span or position. Dry run by default; resumable (a started
  event names the old rows, a finished event marks the version done, leftovers of a failed run are removed first);
  writes paced under the app's request budget. Event type `CLAUSES_RECUT` added to the audit chain.
- Demo status rule (`infra/status-rule.mjs`, applied by `infra/apply-status-rule.mjs`): executive agreements and
  plans are in force unless superseded, by a later version of the same agreement for the same person, by a later
  separation, transition or retirement agreement for that person, or by a later version of the same plan or policy;
  superseded paper is TERMINATED with the superseding document named; an explicit past end date is EXPIRED;
  commercial paper keeps the three-year rule. The seed no longer marks a 2021 severance agreement expired.
- Clause layer: "change of control" and "change in control" are one concept in typing, stored subjects (folded to
  the first spelling) and search (every spelling matched); the same for most favoured nation, non-compete and
  non-solicitation spellings. The segmenter no longer reads a top-level number far ahead of the sequence ("183."
  after clause 9) as a clause, and drops a numbered line with neither heading nor body instead of emitting an
  empty clause. Existing versions keep their clauses until re-indexed.
- Clause search warns `matches_outside_types` with the count of hits a `clause_types` filter excluded, so a typed
  search cannot become a silent claim of absence (on the demo corpus, half the indemnification hits).

## 0.1.0 (2026-12-06)

First version offered outside the project. Built as a Twenty CRM app (twenty-sdk 2.66.0) with MinIO or S3 for
documents and OnlyOffice as an optional editor.

- Contracts, document versions (hashed, app-write-only, presigned upload and download), templates and drafting,
  intake routing, approvals, signature requests, obligations with a daily renewal sweep, matters, routing rules.
- Clause layer: every .docx version is cut into clauses from its own structure; rules type them and read parties,
  dates, amounts, durations, defined terms and governing law as Document facts anchored to clauses; a configured
  model names a subject and summary per clause, resolves the parties, writes a cited digest, proposes the contract's
  metadata as verified proposals (opt-in auto-accept into empty fields) and the duties as proposed obligations.
  Clause-by-clause comparison of any two versions. Four agent tools.
- Counterparty consolidation: duplicate Companies and People proposed from name keys and document aliases, merged
  one confirmed decision at a time.
- Append-only audit chain of document events (hash-chained, daily signed export to write-once storage), including
  one event per model call with latency and tokens; a Model activity tab on Metrics.
- Security: workspace roles decide; routes probe the caller's right before acting as the app; API keys refused on
  member routes unless a dev flag is set. `docs/security-overview.md` and `docs/security-matrix.md`.
- Evaluations of clause labels, auto-accepted values and proposed obligations on a real repository (`docs/eval-*`).
- Known limits and the asks made of Twenty: `docs/clause-layer.md`, `docs/upstream-asks.md`.
