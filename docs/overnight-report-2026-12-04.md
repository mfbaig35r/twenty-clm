# Overnight report, 3 to 4 December 2026

Scope agreed before you went to bed: stand up the Twenty app (Phase 0 S1 and the Twenty-app half of Phase 1) plus the OnlyOffice stretch (S2). Both are done and verified. Nothing left this machine. No git remote, no push.

## What works, verified

| Area | Verified by |
| --- | --- |
| Local Twenty (2020) and isolated test instance (2021), CLI authenticated with a minted API key | `twenty app plan` reports zero drift after each apply |
| Eight objects with fields, relations to Company, Person and WorkspaceMember, three validation rules | Applied cleanly (737 creates); records created and read over REST |
| Document Version is app-write-only | REST write as an API key returns 403 "not writable through the API" |
| Table views, record-page field views, Kanban by status, sidebar entries | Screenshots `infra/screenshots/01`, `02` |
| MinIO with a versioned bucket and a 7-year COMPLIANCE object-locked bucket | `infra/minio-init.mjs` output |
| Routes: sign-upload, sign-download, versions/create, versions/verify; health check | Curl smoke test: PUT via presigned URL, version recorded with SHA-256, download fetched, verify ok |
| Versions panel on the Contract page: list, upload, download link, verify | Playwright drove a real browser upload through the native file chooser; v2's hash equals the local file's (screenshots `03` to `05`) |
| OnlyOffice round trip: open v2, type, force-save, new version | v3 and v4 created with surface BROWSER_EDITOR; `word/document.xml` contains the typed text inside `<w:ins>` with the original text intact (screenshots `10`, `11`) |
| Unit tests 19, integration suite on 2021 (install, schema, CRUD, uninstall), lint, typecheck | All green at the final commit |

Commits, oldest first: scaffold; data model; storage layer and views; Versions panel; browser upload verified; OnlyOffice editor. Six in total, all local.

## The one thing that did not go to plan

The browser editor cannot be framed inside Twenty today. Three measurements:

- Front-component iframes are rendered with `sandbox="allow-scripts"` only, and links opened from them inherit that, so anything they open has a `null` origin. OnlyOffice's editor then fails its own same-origin requests.
- Pages served from app routes under `/s/` carry a CSP `sandbox` header, so the shell route is sandboxed too. A validated custom domain removes that, per Twenty's docs, but still gives no way to reach the editor from a record.
- Page-layout IFRAME widgets are not sandboxed (`allow-same-origin` present) but take a static URL. The templating candidates `{{currentRecord.id}}`, `{{record.id}}`, `{{recordId}}`, `{{id}}` are passed through literally.

What ships instead: the Editor tab picks a version, mints a signed session, and shows a "Copy editor link" button. The link opens `services/editor-shell/shell.html` on the OnlyOffice origin with the signed config in the URL fragment. Every save there becomes a new version in Twenty. This is a hand-off, not an embed, and the Word add-in remains the primary redlining surface in the plan.

Two upstream asks for Félix's team would close it properly: templated IFRAME widget URLs, or `allow-popups-to-escape-sandbox` on front-component iframes.

Two more came out of the side-panel pass on 4 December, both in the front-component renderer:

- Popups position against the wrong box. The renderer wraps each widget in an element with `contain: layout`, which becomes the containing block for absolutely positioned popups, while floating-ui inside the worker measures against the host's outer container. Every twenty-ui Select and Dropdown opened one widget-offset away from its trigger, off-screen in the record side panel. Our workaround portals each popup into a `position: relative` host beside its trigger.
- Popups cannot leave the widget. The widget wrapper clips its overflow, so a calendar taller than the widget is cut off. Our date field opens inline and grows the widget instead. A host-level portal for front-component popups would fix both.

## Defaults I chose for you

- Field name `type` on Contract is reserved by Twenty; it is `contractType`.
- Contract status and type option sets, clause categories, obligation kinds and the version source and surface enums are my first cut; change them in `infra/gen-model.py` and regenerate.
- Matter uses `IconFolder`; `IconFolderLock` does not exist in Tabler.
- App role: read everything, create and update only the CLM objects, never delete. Workspace user roles (Attorney, Approver, Legal Ops) are not written yet.
- Dev secrets: the OnlyOffice JWT secret and MinIO root password are set on the installed app through the metadata API, not in the manifest. They are the obvious dev values and must change before any customer data.
- OnlyOffice runs with `JWT_IN_BODY=true` and `JWT_HEADER=X-OnlyOffice-Token`. The second one is load-bearing: with the default `Authorization` header, OnlyOffice's presigned downloads from MinIO fail with 400.
- Validation rules did not fire on REST writes on the local image (an empty title and an end date before the effective date were both accepted). I did not get to check the UI path. Treat the three rules as unverified.
- The committed `yarn.lock` was briefly rewritten in Yarn 1 format by a parallel process around 09:31; `yarn install` restored the Yarn 4 format and the final commit has the correct one.

## Things I left alone

- Two containers named `vigilant_lovelace` and `wizardly_davinci` started with Docker; they are your ASI and supplier MCP servers, not mine.
- The `twenty app exec` command needs a browser login, which cannot happen non-interactively. Routes were exercised over HTTP with a user token from `infra/local-api-key.py --access-token`.
- The mailbox "sync lost" banner in screenshots is the seeded dev workspace, unrelated.

## How to pick it up

```
cd ~/Projects/twenty-clm
docker compose -f infra/docker-compose.yml up -d     # MinIO + OnlyOffice
twenty local start                                   # Twenty on :2020
cd apps/twenty-clm && twenty app plan                # should report no changes
node ../../infra/shot.mjs /objects/contracts ../../infra/screenshots/check.png
```

Next, in order: the Word add-in spike (S3) with your desktop Word; a design partner for the corpus; a Twenty Organization trial for S5; the upstream conversation about iframes.

## Evening of 4 December: audit log, counterparty export, compare

- **Document event log (ADM-3, ADM-4).** Append-only object the app alone writes, hash-chained on a unique sequence, with an Audit log view. Every audited action writes one: versions created, downloaded, verified, editor opened, drafts, template files, routing, approvals, renewals, obligations, counterparty copies, and every contract status change through a record-event trigger. A daily cron (also `POST /s/events/export`) writes the events since the last export to the object-locked bucket as a signed JSON file whose chain check starts from the previous export's head. Verified: six simultaneous status changes gave six distinct sequences; the file sits in COMPLIANCE lock until 2033.
- **Counterparty copy (RED-5).** `POST /s/versions/export-external` and a "Counterparty copy" button on each version. Removes comments whose author carries the internal prefix (`[Internal]` by default) or that the add-in's custom XML part lists, removes that part, keeps the redline, and stores the result as its own version with source Exported. Verified on a generated three-comment fixture: two internal removed, one external kept, tracked insertion and deletion intact, parts and relationships cleaned.
- **Compare in the browser (RED-4).** The editor session now carries the contract's other versions, presigned and signed as compare requests. In OnlyOffice, Collaboration → Compare → Document from storage offers them, and the editor runs its own compare. Verified by driving the hook from Playwright: the editor accepted the earlier version and raised its compare confirmation.
- Deployment lesson: the document server's nginx serves a precompressed `shell.html.gz` and redirects to an immutable versioned path, so a changed shell needs the `.gz` removed or the container recreated. Written up in `services/editor-shell/README.md`.
- **Security matrix.** `infra/security-matrix.mjs` runs each role against each object, the routes, presigned URLs, object lock and validation rules (`docs/security-matrix.md`). It found that routes ran with the app's rights for every caller; every mutating route now checks the caller's role through Twenty before acting, and API keys are refused on routes unless `ROUTES_ACCEPT_API_KEYS` is set (it is, in dev). Open: validation rules are not enforced on this image.
- **5 December.** Fidelity harness v0 (`docs/fidelity-harness.md`), actor names and a History tab, README and route integration tests, recurring obligations (closing a monthly, quarterly or annual obligation opens the next one), and a Metrics page built from Twenty's own chart widgets over the CLM objects (Contracts folder → Metrics). Navigation items can only point at standalone pages, not dashboards, so Metrics is a standalone page with a grid tab, which renders the same.
- **AI extraction (AI-1), 5 December.** Extraction Proposal object (app-written, never edited by hand), a provider switch (`AI_PROVIDER`: off, stub, anthropic), `POST /s/extractions/propose` plus an automatic run when a counterparty or migrated version arrives, `POST /s/extractions/decide`, and a Review tab on the contract that shows each proposal beside the current value with its confidence and quote. Accepting writes the field and records an event; rejecting records an event. The stub provider is a few honest regexes over the extracted text with modest confidence, enough to run the review loop with no model and no data leaving the server; the Anthropic provider is written and unit-tested on its parsing but has not run live (no key). Values already matching the contract are not proposed.
- **Email intake and NDA self-service (INT-5, Phase 3 self-service NDAs), 5 December.** A public server route verifies an HMAC over the raw body and turns an inbound email into a contract request (type guessed from the words, counterparty matched by sender domain). A shipped workflow offers every new contract to the NDA self-service function, which drafts from the house NDA template and opens an approval step when the request is an NDA at or under `NDA_SELF_SERVICE_MAX_VALUE`, and otherwise says why not. Verified end to end: a signed email about an NDA produced a routed, drafted, pending-approval contract with seven audit events; a 50,000 NDA was left alone; a bad signature is refused. Draft generation and approval opening moved into shared utils on the way.
- **Setup tab and CI, 5 December.** Settings > Apps > Twenty CLM > Setup replaces the generated Variables form with the same variables grouped and explained (storage, editor, renewals and intake, audit log, AI, access), secrets write-only with a Set or Not set tag, and the inbound email endpoint ready to copy. Reading and writing needs the Workspace Apps flag on both the app's role and the admin's; the app role now carries it. Verified by changing the lead time through the tab and reading it back. `.github/workflows/ci.yml` runs typecheck, lint and unit tests on every push, with the integration run on demand; it will sit idle until the account's Actions minutes are restored.
- **Real repository, 5 December.** Plug Power's material contracts from EDGAR (263 exhibits via `edgar-contracts-kit`, downloaded under Fahad's SEC contact) loaded into the dev workspace through `infra/seed-edgar.mjs`: first 71 business contracts since 2012, then on request the whole register, 255 of 256 unique exhibits from 1999 to 2026 as migrated, searchable .docx versions, 76 linked to counterparties created as Companies, 268 extraction proposals. The synthetic data was removed first. `docs/demo-data.md` has the numbers and the parse's limits. The python.org Python needed `SSL_CERT_FILE` pointed at certifi to reach the SEC.

## Night of 5 December: the clause layer

He made the case for chunking contracts on ingestion and surfacing it as a RAG endpoint. I argued for one change
of word, structure rather than chunk, and he said go. v0 is built, applied and run over the whole Plug Power
repository.

**What exists now.** Two objects, Document Clause and Document Entity, written only by the app. A deterministic
segmenter (`src/clauses/segment-docx.util.ts`) reads the .docx XML paragraph by paragraph and cuts clauses from
numbering, heading styles and short emphatic lines, nesting by number depth, with character offsets into the
version's text and a SHA-256 per clause. Typewriter filings (pre-2001 EDGAR, one pre-formatted block per page) are
split on blank lines with wrapped lines rejoined first. Clause types come from heading rules, then a short list of
body phrases; unheaded sub-clauses take their parent's type. Entities are rules only: parties with their short
names from the preamble (names tidied, descriptors and addresses cut), defined terms, dates, amounts, durations,
governing law, emails, each anchored to its clause. Indexing runs when a version is created and through
`POST /s/clauses/index`; `POST /s/clauses/backfill` walks a repository a few versions at a time with a cursor.
Three tools for agents: `find_clauses`, `get_clause`, `find_entities`, each hit citing contract, version, clause
path and offsets. A Clauses tab on the contract. Extraction now reads the preamble and the clauses that carry a
value and cites the clause on each proposal (new relation on Extraction Proposal). Design, limits and status are in
`docs/clause-layer.md`.

**Measured on the real paper.** The harness (`clause-harness.spec.ts`, set `CLAUSE_HARNESS_DIR`) over all 263
exhibits converted the way the seed converts them:

| set | files | fell back to blocks | mean coverage | files with parties read |
| --- | --- | --- | --- | --- |
| HTML exhibits | 163 | 0 | 0.994 | 93 |
| text filings (1999 to 2001) | 100 | 0 | 0.997 | 53 |

The first full run over the workspace had 87 fallbacks. All of them were the text filings, and the cause was one
regex: pandoc writes `<w:br />` with a space and the reader only accepted `<w:br/>`, so each filing collapsed into
one line. Worth remembering as the kind of thing only real paper shows.

**Platform findings, now in `docs/upstream-asks.md` (#6, #7).** The filter API rejects the `search` operand on
`searchVector`, and the generated client has no global `search` query, so the tools match with `ilike`
conjunctions rather than ranked full-text search. After an apply that adds objects or fields, the runtime SDK
client layer stays stale ("type `Query` does not have a field `documentClauses`"); the fix is deleting the stored
client archive and the executor's SDK layer in the container. Also: `toolTriggerSettings` carries only the input
schema (name and description come from the function), `role` is a reserved field name, and the dev server's Node
process was OOM-killed twice while dev, test and OnlyOffice containers all ran; the test container is stopped
(`docker start twenty-app-dev-test` before running the route tests).

**What v0 does not do, honestly.** No ranking in search. Most clause typing is Other in older paper where
headings are sparse (about 73 percent of clauses in the HTML set, 64 percent in the text set, counting
sub-clauses). Entities are not consolidated across contracts; the same company appears under two spellings. No
embeddings: that is the v1 sidecar, and the spike note says why it cannot live inside Twenty.

**Clause changes on the Versions tab.** Pick two versions and the tab lists which clauses were added, removed,
changed (edited words marked, long unchanged text folded), renumbered or unchanged, computed in the browser
from the stored clauses; `diff_clauses` gives agents the same answer. Verified on the Master Lease Agreement
with a second version carrying two marked edits (`infra/make-demo-v2.mjs`, the note on v2 says it is a demo
redline): it reported exactly those two, "(10)" to "(25)" days in Late Charges and an added Insurance paragraph
in Miscellaneous, and nothing else across 69 unchanged clauses. Two more segmenter lessons came out of it:
that lease writes "1.LEASE" with no space after the number, which had hidden half its structure (71 clauses
now, 37 before; 42 of the 163 HTML exhibits gained clauses from the fix, none lost), and a word diff must trim
the common head and tail before the quadratic step or an edit deep in a long clause falls outside the window.

**Metrics, Review and the model pass.** The Metrics page gained a clause-layer row (clauses, share of versions
cut, average coverage, entities read, clauses by type, types by source, entities by type). The Review tab names
the clause each proposal was read from. And a model pass for clauses the rules leave as Other is wired behind
`AI_PROVIDER=anthropic`, after indexing and at `POST /s/clauses/type`: Other clauses only, batches of 40,
labels above 0.6 confidence written with `typeSource = MODEL`. It is unit-tested with a fake transport and
refuses cleanly under the stub provider; it has not been run against a live key because the dev workspace has
none. That is the one piece of tonight's work that is built but not seen working end to end.

**Subjects.** He noticed most clauses were typed Other and asked for an open label. The numbers agreed: 77
percent of top-level clauses are Other, and their headings (Negative Covenants, Audits, Subordination,
Remedies of Indemnitee, Multi-year Budget) are real subjects a 23-entry commercial taxonomy does not cover.
Each clause now carries two labels: the closed type as before, and a subject in open vocabulary, from the
heading at cut time (party names and furniture refused, sub-clauses inheriting) and from the model when one is
configured. The model prompt asks for both at once, for every clause it sees, and the type still only moves
off Other on a confident answer. The Clauses tab and the Document clauses list show the subject; it is
searchable. The repository was re-cut so every clause has a heading-based subject now. The model side is
unit-tested with a fake transport and still unexercised live: no key in the dev workspace.

**Model parties and the live run.** He put an OpenAI key in (the provider is new: Chat Completions, Azure
recognised by host, no fixed temperature because his model rejects one). First live results: on the Master
Lease the subject pass named 64 subjects (Equipment leasing, Lender-placed insurance, End-of-term options,
Finance lease status) and moved 11 types off Other (Net Lease to Payment, Tax Indemnity to Indemnity, Business
Day to Definitions). Party resolution, modelled on the Vector Lex prompt, returns canonical name, role as the
document's own defined term, aliases and whether the party signs; it was right on a lease (Wells Fargo
Equipment Finance, Inc. as lessor), an LLC interest purchase (Antaeus Enterprises, Inc. as investor, which the
migrated contract had left blank) and a 1999 letter agreement (Gary Mittleman as employee, aliases "you" and
"Mr. Mittleman"). The repository-wide labelling run started at the end of the night.

**Summaries, digests and metadata.** Each clause now gets a one-sentence summary from the labelling pass. Each
version gets a digest, four to six sentences with a clause citation on every sentence and an intent (primary
contract, amendment, scoped engagement, unilateral), built from our own clause summaries and facts, never the
raw text. The same call proposes the contract's metadata, each value cited to a clause and cross-checked against
the facts the rules read there; the counterparty comes by elimination against a new "our legal entities"
setting; amendments propose only what they change; and an opt-in auto-accept applies verified, confident
proposals into empty fields with an audit event naming the app. Dry-run on a lease, an amendment and a 1999
letter before touching the repository; the faults it found are in docs/clause-layer.md.

**Eval of the written values, and obligations.** A graded sample of 44 of the 136 values the app had written
found 86 percent right and the errors all of one shape: a date or amount present in the cited clause that is
not the contract's end date or value (an extended closing date, a facility sub-limit, a par value). The prompt
now says what those two fields mean, amendments no longer auto-fill them, values under 1,000 never do, and the
revert reopened the ones already written (`docs/eval-auto-accept-2026-12-06.md`). Then obligations: the model
reads each version's clauses and proposes the duties a team would track, as Obligation records marked proposed
and citing their clause, with Accept and Dismiss on the Obligations tab. The Master Lease dry run produced 29,
all real, from rent to quarterly financials to the end-of-term notice.

**Where the repository ended up, 6 December evening.** Every version cut (27,381 clauses, 12,952 facts); 255 of
256 digested with an intent, the one miss a very long LLC agreement the slow model timed out on twice; 14,397
clauses with a model subject and the rest inheriting one; clauses typed Other down from 71 to 55 percent. The
app filled 256 contract values on its own under the rule, 633 proposals wait for a person. Contracts typed
Other 210 to 156; with no governing law 251 to 190; with no counterparty or contact 140 to 54. End dates and
notice periods moved little, which is right: most of this paper has no fixed end and amendments are excluded by
the rule. 4,559 obligations proposed across 243 contracts, grouped for review.
