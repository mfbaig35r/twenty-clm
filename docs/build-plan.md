# Twenty CLM Extension — Build Plan

Dec 3, 2026 · v1 · @Mirza Baig · built from Conceptual Requirements v2

## Summary

Four phases and three gates, with a two-week spike phase in front. The first sellable release (end of phase 2) is a Twenty app plus a Word add-in plus three containers, estimated at four to five months of focused work for one lead working with AI coding agents. Everything we write is MIT.

The plan departs from the v2 architecture in one way: most of what v2 called "services" becomes logic functions inside the Twenty app. Twenty's app runtime gives us HTTP routes, cron, database-event triggers, secrets, a 15-minute timeout and a typed API client, which covers storage signing, the editor callback, signature webhooks, alerts and AI extraction. A separate container exists only where the function runtime cannot do the job: the OnlyOffice document server, the Word add-in's static host, a small search and log service, and the migration CLI. Fewer moving parts, and all of it upgrades with Twenty.

**Facts from Twenty's docs that shape this plan**

- Apps are TypeScript packages. Entities are files with one `export default define*()` call, detected by AST analysis. Objects, fields, relations, validation rules, roles, logic functions, workflows, views, navigation items, page layouts, front components, command menu items, settings items, install hooks.
- Record pages are customisable in code: `definePageLayout` with tabs and widgets, where a widget is a `FRONT_COMPONENT`, a relation list, a built-in widget, or an `IFRAME`. The IFRAME widget is how the browser editor appears on the Contract page.
- Front components are sandboxed React in a Web Worker with a partial DOM. Twenty's docs say they are "still under active development" and "advanced usages can fail". We use them for panels, buttons and forms, never for the editor.
- Logic functions: triggers are `httpRoute`, `cron`, `databaseEvent` (created, updated, deleted, destroyed, restored, upserted, filterable by field and condition), `appEvent`, and `serverRoute` (one URL for all tenants, resolver verifies the signature and picks the workspace, which is what Docusign and Slack need). Timeout up to 15 minutes. Secrets through `serverVariables`, filled in by the workspace operator. Outbound hosts can be allow-listed. Runtime dependencies capped at 250 MB. API budget 500 requests per minute per app.
- Workflows ship with the app through `defineWorkflow`, and a logic function can be exposed as a workflow action with `workflowActionTriggerSettings`. Approval routing is therefore configurable by legal ops in the workflow builder, using actions we ship.
- Tooling: `twenty local start` runs a full Twenty in Docker on port 2020, `twenty app init` scaffolds a project with vitest unit and integration tests and GitHub Actions, `twenty app dev` live-syncs, `twenty app plan` and `apply` are the bounded commands for CI, `twenty app publish --private` deploys to our production server, `twenty app pull` recovers source from a workspace. Node 24.5 or newer, Yarn 4.
- Twenty publishes official agent skills for Claude Code (`create-app`, `develop-app`). We install them on day one.
- The `twenty-sdk` package is MIT. There is no licence tension between our MIT code and the SDK it builds against.

## Repositories

| Repo | Visibility | Contents |
| --- | --- | --- |
| `twenty-clm` | Public, MIT | Monorepo. `apps/twenty-clm` (the Twenty app), `apps/word-addin`, `apps/request-portal` (phase 3), `services/clm-services` (search index, document log, exporter), `infra/` (compose files, deployment notes), `docs/` (these documents, the security overview, the data-flow diagram). |
| migration tool | Public, MIT (existing) | Stays in its own repo. Gains a Twenty writer and the exporter in phase 1. |
| `twenty-clm-corpus` | Private | The fidelity corpus: real counterparty .docx files under NDA, expected OOXML counts, Word compare outputs. Never leaves this repo. No CI here. |

The public monorepo gets GitHub Actions for free. The scaffolded `ci.yml` runs lint, typecheck, unit tests and an integration test against a throwaway Twenty instance; `cd.yml` deploys on push to main. We keep both and add the fidelity harness as a job that pulls the corpus only on a self-hosted runner.

**Language.** The Twenty app, add-in, portal and clm-services are TypeScript, the same language as the SDK. The migration tool stays in whatever it is written in. One decision needed from you: which language the migration tool is in, so the exporter and AI extraction can share its document parsing if that is sensible.

## Runtime topology

One Twenty deployment per region. Each deployment is a small compose stack at first, moving to something orchestrated only when a second region or a second large customer forces it.

| Container | Role | Phase |
| --- | --- | --- |
| Twenty server, worker, Postgres, Redis | Twenty itself, self-hosted, Organization licence per workspace | 1 |
| OnlyOffice Docs Community 9.4+ | Browser editor. Opened in an IFRAME widget with a JWT-signed config; calls our logic function on save | 3 (spiked in 0) |
| MinIO (local) or S3 / R2 (production) | Versioned bucket for every file; separate object-locked bucket for signed copies | 1 |
| clm-services | Node. Postgres full-text index over extracted document text, append-only document event log with daily export to the WORM bucket, the exporter endpoint. Own database in the Twenty Postgres instance | 2 |
| Word add-in static host | Office.js single-page app over HTTPS. Static hosting, no server | 1 |
| migration CLI | Run by an admin against a workspace API key. Not a long-running container | 1 |
| Request portal | Small web app for requesters, magic-link auth | 3 |

Everything else (storage signing, version creation, hashing, alerts, approval actions, signature send and receive, AI extraction, intake routing) is a logic function in the app.

## Phase 0: spikes (about 2 weeks)

Six spikes, each with a pass bar. The point is to find the platform limits before the plan depends on them. Results go in `docs/spikes/`.

| Spike | What we build | Pass bar |
| --- | --- | --- |
| S1 Twenty app skeleton | `twenty app init`, the Contract and Document Version objects, a role, a record page layout with one front-component panel and one IFRAME widget, a navigation item | Objects sync with `twenty app plan` and `apply`; the panel renders a list of versions; the IFRAME widget loads an external URL with a per-record query string |
| S2 OnlyOffice round trip | OnlyOffice in Docker, a logic function that mints a signed S3 URL and a JWT editor config, a second logic function on an `httpRoute` that receives the save callback and writes a Document Version | A .docx with tracked changes opens, is edited, saves, and the new version downloads from S3 with the edits as tracked changes |
| S3 Word add-in round trip | Sideloaded Office.js add-in: list versions, pull a version into Word, push the current document back as bytes (`getFileAsync`), trigger Word's own compare against a previous version | Bytes round-trip unchanged when no edit is made (same SHA-256); compare opens in Word on desktop |
| S4 Fidelity harness v0 | Script that takes a .docx, counts revisions, comments, numbering definitions and sections in the OOXML, runs it through S2 and S3, and diffs the counts | Works on 10 corpus files; reports per-file pass or fail |
| S5 Twenty Organization trial | A trial Organization workspace with SSO configured against a test IdP; audit log inspected | Known answers to: does the audit log record views; what does the licence cost; is the seat model per user |
| S6 Migration dry run | Migration tool writes 50 contracts from a LawVu or Lexion sample into the S1 objects through the API | Reconciliation report shows counts in equal counts out |

**Decisions the spikes settle**

- S1 decides how much UI lives in front components versus linked pages. If the partial DOM blocks something ordinary (file upload, rich tables), that feature moves to a page served by a logic function route on our custom domain, where there is no sandbox.
- S2 decides whether OnlyOffice stays the default browser editor. A failure on tracked changes here moves Collabora up.
- S3 decides whether compare is Word's compare (fast, desktop only) or a server-side redline (slower to build, works everywhere). Default is Word's compare for release 1.
- S5 settles two open questions from the requirements doc and tells us whether to put the Organization licence in the hosting price or sell the Free tier to small teams.

## Phase 1: foundation (6 to 8 weeks)

**Requirements:** RED-1, RED-2, RED-3, REP-2, MIG-1, MIG-2, ADM-1.

**Twenty app**

- All eight objects with fields and relations, validation rules (a Contract needs a Company; a Version needs a hash), the status select driving the Kanban, saved views per persona, navigation items.
- Record page layout for Contract: Home tab (fields), Versions tab (front-component panel: list, upload, download, open in Word, compare), Approvals and Obligations as relation lists.
- Roles: Attorney, Approver, Legal Ops, Read-only. Object and field permissions on the Free tier. The app's own role is least-privilege: create-only on Document Event, no delete anywhere.
- Logic functions: `storage.sign-upload`, `storage.sign-download`, `version.create` (hash, store, write record), `version.verify` (re-hash a file against its record), `contract.status-changed` database-event hook that writes a Document Event.
- Install hooks: create the buckets' configuration record, seed a default Template, run a health check that verifies S3 credentials and bucket versioning.

**Word add-in**

- Office.js task pane: sign in with the Twenty workspace (API key for now, SSO token in phase 2), search contracts, list versions, open a version into Word, save as a new version with a note, compare with any earlier version using Word's compare.
- Manifest sideloading for the design partner; AppSource listing is out of scope.

**Storage**

- Versioned bucket, object-locked bucket, lifecycle rules, bucket policy that only our app's credentials can read. SHA-256 computed in the function and stored on the Version.

**Migration tool**

- Twenty writer: Company, Person, Contract, Document Version, Obligation. Idempotent on a source ID so re-runs update rather than duplicate.
- Reconciliation report as a Markdown file and as a Migration Run record in Twenty.
- Exporter skeleton: dumps a workspace's Contracts, Versions and files to the same format the importer reads.

**Fidelity harness**

- Corpus grows to at least 50 files from the design partner's migration, categorised: heavy tracked changes, nested numbering, tables, footnotes, cross-references, mixed authors.
- Runs on every change to the add-in or editor path. Pass bar for the add-in path: zero lost revisions, comments or numbering definitions on all files. The browser path is measured but does not gate yet.

**Security and SOC 2 groundwork**

- Access control policy, change management (protected main, required reviews), logging plan, vendor list, risk register. These are documents, started now because the auditor will want twelve months of evidence.

**Human review checkpoints**

- Role definitions and the app's own permissions.
- Storage policy and credential handling.
- Hash and verify functions.

> **Gate 1.** The design partner's legacy repository is imported and reconciled, and its attorneys open and save real contracts through the add-in with no lost revisions on the corpus.

## Phase 2: first sellable release (8 to 10 weeks)

**Requirements:** INT-1, INT-3, DRF-1, RED-4, RED-5, APP-1, SIG-1, REP-1, OBL-1, AI-1, ADM-3, ADM-4.

**Intake and triage**

- Request forms as `RECORD_FORM` page layouts per contract type, one per Template. Conditional fields come in phase 3.
- Triage as a shipped workflow: on Contract created in Requested, call our `intake.route` action, which applies rules (type, value, region, business unit) stored on a Routing Rule object that legal ops edits in Twenty. Manual reassignment is just editing the owner.

**Drafting**

- `draft.generate`: fills a Template's .docx with Contract fields (docxtemplater or equivalent), stores it as Version 1 with source internal.

**Redlining**

- Compare (RED-4) via Word's compare from the add-in, and a server-side fallback that produces a compare document for the browser only if S3 made that necessary.
- Internal comments (RED-5): author prefix convention plus a custom XML part written by the add-in; `version.export-external` strips both and stores the stripped file as its own Version with source external.

**Approvals**

- `approval.request` and `approval.decide` as workflow actions. Approval rules live in Twenty workflows that legal ops can edit: value thresholds, contract type, deviation flags. Decisions write Approval records and a Document Event.

**Signature**

- Docusign connector: `signature.send` creates an envelope from the final Version, `signature.webhook` as a `serverRoute` resolver that verifies the HMAC and dispatches to the workspace, `signature.complete` fetches the signed PDF and certificate, stores them in the WORM bucket and moves status to Signed.

**Repository**

- clm-services: on every Version created, extract text (docx and pdf), index it in Postgres full-text. A standalone page in the app (front component or routed page, per S1) runs search and links to records. Twenty's own filters cover metadata search; this covers document content.

**Obligations**

- `alerts.daily` cron: finds Contracts whose notice or end date falls within each configured lead time, creates an Obligation if missing, notifies the owner through Twenty's inbox and email. Lead times are a workspace setting via `defineSettingsMenuItem`.

**AI extraction**

- `extract.propose` on Version created with source counterparty or on migration import: sends the document text to the configured model provider, writes an Extraction Proposal record with field, value, confidence and a quote from the source. A front-component panel shows proposals side by side with current values; accepting writes the field and a Document Event. Provider is a `serverVariable`; the model is pinned in config and recorded on each proposal. AI can be turned off per workspace.

**Admin**

- Organization licence active: SSO through the customer's IdP, Twenty audit log on.
- Document Event log in clm-services: file view, download, export, approval, signature and permission events, exported daily as a signed JSON file to the WORM bucket.
- Security overview and data-flow diagram published in `docs/`, naming which control comes from Twenty and which from us.

**Human review checkpoints**

- Signature flow end to end, including webhook verification.
- Export stripping of internal comments on the corpus.
- Extraction review UI: no proposal is ever written to a field without a click.

> **Gate 2.** The design partner runs a live contract from request to signed PDF without leaving Twenty and Word. Pricing conversation starts after this gate.

## Phase 3: depth (8 to 10 weeks)

**Requirements:** RED-6, DRF-2, INT-2, INT-4, INT-5, INT-6, ADM-2, OBL-2, RPT-1.

- Browser editor switched on per workspace once the corpus passes on the OnlyOffice path at the same bar as the add-in. The IFRAME widget on the Contract page and the save callback are already built in S2; this phase hardens them (JWT rotation, forced save, concurrent editing lock, counterparty time-limited links).
- Clause library: Clause object populated from the design partner's playbook, insertion from the add-in, fallback positions shown.
- Request portal: magic-link web app on the same API; status, comments, attachments. Conditional forms. Email, Slack and Teams intake, each a `serverRoute` that creates the same Contract record.
- Self-service NDAs: a workflow that generates from a Template and sends for signature within limits legal sets.
- Ethical walls: Matter object plus Twenty row-level permissions (Organization tier).
- Recurring obligations, dashboards for cycle time, volume by stage and upcoming renewals (Twenty dashboards over our objects).

> **Gate 3.** Corpus passes on the browser editor, and a second customer is live.

## Phase 4: breadth (open)

SIG-2 second e-signature provider, RED-7 deviation flagging against the clause library, AI-2 repository Q&A with citations, APP-2 approvals from email and Slack, INT-7 intake reporting, ADM-5 SCIM. Sized after Gate 3.

## Testing strategy

| Layer | Tool | Runs |
| --- | --- | --- |
| Twenty app unit | vitest (scaffolded) | Every push |
| Twenty app integration | vitest against `twenty local start --test` on port 2021, installs and uninstalls the app | Every push, on the public repo's free runners |
| Logic functions | `twenty app exec --name <fn> --payload` in CI with fixture payloads | Every push |
| Fidelity corpus | Harness from S4 against add-in and editor paths | Every change to add-in or editor code, on a self-hosted runner with the private corpus |
| End to end | Playwright through Twenty's UI for the five core journeys | Nightly and before each gate |
| Security | Permission matrix test (each role tries each operation on each object), signed URL expiry, webhook signature rejection, WORM write-once | Before each gate |

## Working method

- Install Twenty's `create-app` and `develop-app` agent skills in Claude Code at the start. Use `twenty app plan` before every `apply`, and never `apply --yes` against a workspace with customer data.
- One Twenty version pinned in `engines.twenty`; upgrade deliberately, run the full suite, then move.
- The private corpus never enters a public repo, a prompt to a hosted model, or a CI log. The harness reports counts, not content.
- Human review is mandatory on the checkpoints listed per phase, and on anything touching permissions, storage credentials, signature or export.

## Estimates

| Phase | Effort | Cumulative |
| --- | --- | --- |
| 0 Spikes | 2 weeks | 2 weeks |
| 1 Foundation | 6 to 8 weeks | 8 to 10 weeks |
| 2 First sellable release | 8 to 10 weeks | 16 to 20 weeks |
| 3 Depth | 8 to 10 weeks | 24 to 30 weeks |

Assumes one lead full time with AI coding agents, a design partner available for weekly sessions from phase 1, and no surprises in S1 to S3. A failure in S2 adds two to three weeks for a Collabora swap. If the design partner's attorneys will not install an add-in, phase 1 loses two weeks and phase 2 gains four, because the browser editor moves forward.

## Inputs needed from you before Phase 0

1. Where the migration tool lives and what language it is in.
2. A design partner, or a shortlist, so the corpus and the spikes use their real documents.
3. A LawVu or Lexion sample export for S6, even a small one.
4. A Docusign developer account and a test identity provider (Okta or Entra developer tenant) for S5.

## Phase 0 results (overnight build, 2026-12-04)

| Spike | Result | Detail |
| --- | --- | --- |
| S1 Twenty app skeleton | Pass | Eight objects, relations to Company/Person/WorkspaceMember, validation rules, views, Kanban, record page tabs, two front components, all synced with `twenty app apply`. Front components handle file inputs, fetch to presigned URLs, and calls to app routes. |
| S2 OnlyOffice round trip | Pass, with a caveat | A .docx opens, is edited with tracked changes on, force-saves, and lands as a new Document Version whose XML carries the edit as a tracked insertion. Caveat: the editor cannot be framed inside Twenty today (see the overnight report), so the Editor tab hands out a link. |
| S3 Word add-in | Not run | Needs desktop Word and a sideloaded manifest; left for a daytime session. |
| S4 Fidelity harness | v0 built 5 Dec | `infra/fidelity-harness.mjs` counts revisions, comments, numbering, sections and more, runs the add-in, export and browser paths, and diffs. Passes on the synthetic samples; the corpus is still needed for the real bar (`docs/fidelity-harness.md`). |
| S5 Twenty Organization trial | Not run | Needs a trial licence. |
| S6 Migration dry run | Not run | Deferred on request. |

Platform facts learned, which the plan now depends on: `twenty app exec` needs a signed-in user (API keys cannot run functions, so routes are exercised over HTTP with a user token); routes under `/s/` cannot forward the Authorization header; allowed outbound hosts must contain a dot; Document Version can be made app-write-only with `disabledObjectPermissionActions`, which the REST API honours; validation rules did not fire on REST writes on the local image (unverified whether they fire in the UI).
