# Twenty CLM

Contract lifecycle management built as an app for [Twenty](https://twenty.com), the open-source CRM.
Request, triage, draft from a template, redline in Word or in the browser, approve, sign, renew, with an
append-only audit log and immutable, hashed document versions. MIT licensed, every part of it.

Status: pre-release. The core journeys run end to end on a local stack, up to signature: the Docusign
connector is not built yet. See `docs/build-plan.md` for the phases and
`docs/overnight-report-2026-12-04.md` for what has been verified and how.

## What is in the repo

| Path | What |
| --- | --- |
| `apps/twenty-clm` | The Twenty app: fifteen objects, roles, logic functions (routes, cron, record triggers), page layouts, front components, workflows |
| `apps/clm-mcp` | MCP server over the app's routes, answering as the signed-in member |
| `apps/clm-migrate` | Migration tool: imports a shared drive and accounts for every file it finds |
| `apps/word-addin` | Office.js task pane: pull a version into Word, push it back, compare with an earlier one |
| `services/editor-shell` | One static page that mounts OnlyOffice from a signed config, served from the document server |
| `infra` | Local compose for MinIO and OnlyOffice, the dev API key, seed data, workspace roles, the security matrix, the fidelity harness, Playwright helpers |
| `site` | A static page introducing the project to legal ops teams (not deployed) |
| `docs` | Requirements (v1, v2), build plan, deployment, security overview and matrix, roles, fidelity harness, reports |

## How it fits together

Twenty holds the data model and the UI. Contracts, document versions, templates, clauses, obligations,
approvals, signature requests, matters, routing rules and document events are Twenty objects, so every
Twenty view, filter, workflow and permission applies to them. The app adds:

- **Logic functions** behind `/s/` routes for everything that touches files or needs to run as the app:
  presigned uploads and downloads, version creation with SHA-256 and text extraction, template filling,
  the browser editor session and save callback, approvals, renewal decisions, the counterparty export,
  extraction proposals and decisions, the daily renewal sweep and the daily audit-log export.
- **Front components** on the contract page: Versions, Editor, Approvals, Obligations, History, Review,
  plus an overview page, a metrics page and a request form.
- **Storage** in any S3-compatible bucket: a versioned bucket for every file, an object-locked bucket for
  signed copies and the audit-log exports. Nothing is ever overwritten; each save is a new version.
- **An audit log** (`documentEvent`) that only the app can write, hash-chained in sequence, exported daily
  as a signed file to the object-locked bucket.

Authorization stays with Twenty's workspace roles. Before a route changes anything it asks Twenty whether
the calling member may update the target record; see `docs/security-matrix.md`.

## Screens

The Plug Power repository from SEC EDGAR, loaded with `infra/seed-edgar.mjs`. A 67-second silent tour of the same
workspace: [docs/media/walkthrough.mp4](docs/media/walkthrough.mp4) (1 MB, `node infra/walkthrough-video.mjs` records it).

| | |
| --- | --- |
| ![Review tab: digest with clause citations, proposals verified against clause facts](docs/media/04-review.png) Review: the digest cites its clauses; each proposed value is checked against the facts read from the cited clause | ![Clauses tab: subjects, summaries and facts per clause](docs/media/03-clauses.png) Clauses: every version cut into clauses with a subject, a summary and the facts it states |
| ![Versions tab: clause-by-clause comparison of two versions](docs/media/06-versions.png) Versions: two versions compared clause by clause, edited words marked | ![Obligations tab: duties read from the document as proposals](docs/media/05-obligations.png) Obligations: the duties in the document, each citing its clause, accepted or dismissed in groups |
| ![Model activity: calls, latency, tokens and the fields the app filled on its own](docs/media/08-model-activity.png) Model activity: every model call from the audit log, and what the app filled on its own | ![Counterparties: duplicate companies and people with evidence](docs/media/09-counterparties.png) Counterparties: records that read as the same party, merged one confirmed decision at a time |

## Run it locally

Prerequisites: Node 24, Docker, the Twenty CLI (`npm i -g twenty-sdk`), Python 3 for two helper scripts, pandoc for the sample corpus.

```sh
# 1. Twenty itself (seeded dev workspace on :2020) and the supporting services
twenty local start
docker compose -f infra/docker-compose.yml up -d
node infra/minio-init.mjs                      # buckets, versioning, object lock

# 2. A dev API key for the seeded workspace, then install the app
python3 infra/local-api-key.py > .twenty-local-api-key
cd apps/twenty-clm && yarn && twenty app apply && cd ../..

# 3. Point the app at the local MinIO and OnlyOffice (dev values only; production sets its own under
#    Settings > Apps > Twenty CLM > Setup)
node infra/set-app-variables.mjs --dev

# 4. Roles, demo data
node infra/setup-workspace-roles.mjs
node infra/seed-edgar.mjs                       # 22 real Plug Power contracts from SEC EDGAR (infra/samples/edgar)
node infra/apply-status-rule.mjs --apply        # once the passes finish: executive paper active unless superseded
node infra/seed-demo.mjs                        # or a synthetic pipeline with requests, approvals and renewals
```

Open http://localhost:2020, sign in as the seeded user (`tim@apple.dev`), and look under Contracts. To have the
clause layer label, digest and propose on upload, set AI_PROVIDER and AI_API_KEY under Settings > Apps > Twenty CLM >
Setup (`anthropic`, or `openai` with any Chat Completions endpoint via AI_BASE_URL); without a key the rules run alone.

## Back up the dev database first

The local Twenty keeps its Postgres in the `twenty-app-dev-data` volume and nothing backs it up. `infra/backup-dev-db.sh`
dumps it to `infra/backups/` (ignored by git, newest 14 kept) and `--restore FILE` loads one back. Run it before
`twenty app apply`, a reseed, or the integration tests: those tests uninstall the app, which deletes every CLM
record, and they now refuse any workspace but the test instance for that reason.

## Tests and checks

```sh
cd apps/twenty-clm
yarn client:restore                                  # typed client from client-schema.graphql; no Twenty needed (CI does this)
yarn typecheck && yarn lint && yarn format:check && yarn test:unit   # pure logic, fast; Prettier with Twenty's settings
# after an apply that changed objects or fields: yarn client:snapshot, and commit client-schema.graphql
twenty local start --test                            # a second Twenty on :2021 for integration tests
TWENTY_API_URL=http://localhost:2021 TWENTY_API_KEY=$(cat ../../.twenty-test-api-key) yarn test
cd ../..
node infra/security-matrix.mjs                       # roles, routes, presigned URLs, object lock
node --experimental-strip-types infra/fidelity-harness.mjs --browser   # redline fidelity across the three paths
CLAUSE_HARNESS_DIR=<folder of .docx> yarn --cwd apps/twenty-clm vitest run --config vitest.unit.config.ts src/clauses/__tests__/clause-harness.spec.ts
```

On an 8 GB Docker VM the dev instance, the test instance and OnlyOffice do not fit together: the test instance's
Node process gets OOM-killed during `app apply`. Pause the dev instance and OnlyOffice (`docker stop twenty-app-dev
clm-onlyoffice`) for the integration run and start them again afterwards.

## What v1 is, and what is experimental

v1 claims: intake and routing, templates and drafting, hashed document versions, the clause layer (clauses, facts,
subjects and summaries, digest, cited and verified proposals with opt-in auto-accept, proposed obligations, clause
diff, four agent tools), approvals, obligations with the daily sweep, the audit chain with its daily export,
counterparty consolidation, workspace roles enforced on every route. Everything in that list has run against a real
repository of 256 filed contracts and has unit or integration tests behind it.

Experimental, present in the repo but not part of what v1 promises: the OnlyOffice browser editor (works, but opens
in its own tab because of the front-component sandbox, and fidelity is still being measured), the Word add-in (built,
not yet exercised in desktop Word), semantic search over clauses (design only), the migration tool (imports and
reconciles a drive or another CLM's export, reads it, groups copies and families, review in Twenty, OCR for
scans; exercised on synthetic drives and exports, not yet on a customer's). Docusign is not built: only the
Signature Request object exists.

## Migration

`apps/clm-migrate` imports a shared drive, or an export from another CLM (a spreadsheet of contracts and their
files, mapped column by column with a mapping a person checks); `ocr` reads a run's scans locally with tesseract
without changing the stored file. `plan` reads the folder without sending anything: what would be
imported, what skipped and why, which files are duplicates, which PDFs are scans. `run` imports the Word documents
and PDFs as contracts with a version of unknown origin, and records every file found as a Migration Item with an
outcome, so the run's reconciliation report (computed by the app from those items) accounts for each file by name.
Runs stop cleanly and resume. `read` then reads what a run created (clauses and facts, and with a model the
labels, parties, digest, proposals and obligations), a few files at a time, recording each file's reading state;
importing itself never calls a model. `group` then offers copies of one document to merge (the executed copy
suggested) and amendments to link under their agreement (a new Parent contract relation), each confirmed by a
person. On the run's page, Files, Copies and Values tabs show every file's fate, the same grouping decisions,
and a sample check per field before the rest of that field is accepted in bulk. See `apps/clm-migrate/README.md`.

## Agents

`apps/clm-mcp` is an MCP server over the same routes the UI uses: ten tools (portfolio snapshot, counterparty
resolution that returns candidates and never picks, contract search and detail, clause search and evidence,
renewals, obligations with proposed and accepted kept apart, and one write, deciding an extraction proposal, as a preview the user confirms and a commit that returns
the audit receipt) answering as the signed-in member, with an exact total and a cursor on every list, a coverage
block on every clause answer so an agent never reads "not found where indexed" as "absent", and stable error
codes. Setup and the identity model are in `apps/clm-mcp/README.md`;
`node infra/mcp-smoke.mjs` walks the research tasks through it against a live workspace. Twenty's own `/mcp`
endpoint exposes generic record tools alongside; the adapter exists because the app's clause tools are not
reachable there yet (`docs/upstream-asks.md`, ask 11).

## Known limits, honestly

What four core-team-perspective reviews left open, with the reasoning: `docs/review-backlog-2026-12-07.md`.

- Twenty sandboxes front-component iframes to a null origin, so the browser editor opens in its own tab
  rather than inside the record page. Two small upstream changes would fix it; they are written up in
  the overnight report.
- A run triggered by an API key carries the app's role, not the key's, so routes refuse API keys unless
  the workspace opts in. Members are checked properly.
- Validation rules are not enforced on the dev image; the request form enforces the same rules client side.
- Signature: the Docusign connector (send, webhook, signed copy to the locked bucket) is not built. Only its
  record, Signature Request, exists. It waits on a developer account.
- The model passes have run end to end against an OpenAI-compatible endpoint. The Anthropic provider shares the
  prompts and parsers and has unit tests, but has not yet been run live.
- Twenty returns at most 200 rows per query; every list that can be longer walks the cursor. A new query that
  forgets to will silently see 200 (`docs/upstream-asks.md`, item 8).
- The app's own budget is 500 requests a minute. Repository-wide scripts pace themselves; a second heavy job
  started alongside one sees 500s from the limiter.

## Licence

MIT. Twenty itself is AGPL and runs as a separate service; this repository contains no Twenty core code.

## Clause layer

Every stored .docx version, and every PDF with a text layer, is cut into clauses from the document's own numbering
and headings (deterministic, no model), typed by rules and given a subject (a few words naming what the clause regulates, from the heading or the
configured model), and the parties, dates, amounts, durations, defined terms and governing law in each
clause are read out as Document facts anchored to it. Clauses and facts are ordinary records: searchable,
filterable, permission-scoped, visible in the Legal library and on the contract's Clauses tab. A model digest of the latest document sits on each contract, every sentence citing its clauses, and the metadata the document supports (title, type, counterparty, dates, notice, law, value) arrives as cited, cross-checked proposals on the Review tab; an opt-in setting lets verified proposals fill empty fields on their own. The duties in a document arrive as proposed obligations on the Obligations tab, each citing its clause, for a person to accept or dismiss. The Versions tab compares any two versions clause by clause: added, removed, changed with the edited words
marked, renumbered. Agents get four tools: `find_clauses`, `get_clause`, `find_entities`, `diff_clauses`, each
answer citing contract, version, clause path and offsets. Extraction reads the clauses that carry a value and cites the clause on every proposal. Design, limits
and status: `docs/clause-layer.md`. Re-cut a repository after a segmenter change with
`node infra/backfill-clauses.mjs --force`.

Two more pages sit in the Contracts folder. Metrics has a Model activity tab: every call the app made to the
configured model this week (latency, tokens, failures, by purpose), from the audit log, beside the fields the app
filled on its own with the clause and confidence behind each. Counterparties lists Companies and People that read
as the same party, with the contracts and document names behind each record, and merges them one confirmed click
at a time; nothing merges on its own (`docs/consolidation.md`).

