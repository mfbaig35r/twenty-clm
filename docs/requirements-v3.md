# Twenty CLM Extension, Requirements v3: platform fidelity and trust

Dec 7, 2026 · v3 · @Mirza Baig

## Why a v3

v1 and v2 described what the product does. v3 describes what the code has to be before the Twenty core team, a
design partner's security reviewer, or a second engineer can trust it. It comes out of four read-only reviews run
on 7 December from the core team's point of view (platform idioms, code quality, security and data model, front
end). The blockers and the should-fix items from those reviews shipped the same day; `review-backlog-2026-12-07.md`
lists what was left. This document turns that list into requirements with acceptance criteria, an approach, and
an order, so each item is a decision with a reason rather than a loose end.

Every requirement is written against the Plug Power repository in the dev workspace (256 versions, 27,000 clauses)
and the route integration tests on the test instance; "done" means the acceptance criteria hold there.

## Goals, non-goals and success measures

**Goals**

- Authorization that a Twenty engineer recognises as the platform's own: Twenty's role check on the caller's
  write, not a probe followed by a privileged write.
- Every path that leaves the workspace or trusts input from outside (email intake, model endpoints) bounded and
  signed.
- The IO layer testable without a live workspace, and one end-to-end test that proves the whole clause pipeline.
- Data modelled with Twenty's own types where a text field is standing in for a relation or a list.

**Non-goals**

- New features. Nothing here adds capability a user would notice, except where an attorney's experience gets
  more honest (a cited reason, a clearer refusal).
- Replacing the clause layer's deterministic core. The segmenter, classifier, extractors and parsers are the
  strongest part of the app and are not in scope.

**Success measures**

- The security matrix (`infra/security-matrix.mjs`) and the route integration tests pass with the API-key flag
  off in the test workspace, including one shipped workflow run end to end.
- The unit test count for `src/clauses/*.service.ts` and `src/logic-functions/` rises from zero to one spec per
  file, and one integration test covers upload → index → type → digest → diff.
- A Twenty core engineer reading `src/logic-functions/` finds no route that writes a member-owned object as the
  application.

## Requirements

Each requirement has an id (TR for trust, PF for platform fidelity, DM for data model, QA for testing), a
priority (Must for the next release, Should for the one after, Could for later), the finding it answers, what
"done" looks like, and the approach.

### TR-1 Inbound email intake trusts nothing it cannot verify (Must)

*Finding.* `intake-email-create` links the counterparty by `domainName ilike %domain%` from the From header,
which a sender can forge and which matches `notacme.com` for `acme.com`; `intake-email-resolve` reads the
workspace id from the query string, outside the HMAC.

*Acceptance.*

- A request whose signature does not cover the workspace id is refused with 401.
- The counterparty is linked only on an exact, case-insensitive host match against `domainName.primaryLinkUrl`,
  and only as a proposal: the contract is created with no counterparty and one open Extraction Proposal of kind
  `counterpartyName` with the matched company's name, verification `NOT_CHECKED`, provider `intake`.
- The audit event carries the sender's domain and the subject's length, never the address or the subject (already
  so since 7 December; kept).
- An integration test posts a signed body with a wrong workspace id (401), a forged From on a known domain (contract
  created, no counterparty, one proposal), and a subdomain of a known domain (no match).

*Approach.* Include `workspaceId` in the string the provider signs (document the exact concatenation in
`docs/deployment.md`); compare hosts with a URL parse, not a substring; reuse `applyProposal` so a person's
accept goes through the same path as every other proposal.

### TR-2 Every outbound model call has its own timeout (Must)

*Finding.* Neither completion function passes an `AbortSignal`; "transient" detection depends on the platform
killing the function after its outbound limit, and a slow model holds a function for its full timeout.

*Acceptance.*

- `anthropicComplete` and `openaiComplete` take a `timeoutMs` (default 120,000) and abort with an error whose
  message names the limit; the MODEL_CALL event records `timeoutMs` and `ok: false` with that message.
- `isTransientModelError` recognises the abort so the label batch split-and-retry still applies.
- Each pass's route timeout is at least the per-call timeout times the number of calls the pass can make plus a
  margin, and that arithmetic is written next to `timeoutSeconds` in each logic function.
- Unit tests with a fake fetch that never resolves prove the abort for both providers.

### TR-3 Writes happen as the caller wherever Twenty can judge them (Must)

*Finding.* Routes prove the caller's right with an empty update in the caller's context, then write with the
application client. It is sound for object and row rules but it is a mutation used as a question, it cannot see
field-level rules, and it is not the platform idiom (upstream ask 9 covers the platform side).

*Acceptance.*

- For Contract, Obligation, Approval, Template, Company and Person, every route performs its real write with
  `new CoreApiClient()` (the caller's context); a permission error from that write is what becomes the 403. The
  empty-update probe is deleted from those routes.
- The application client remains only for the app-only objects (Document Version, Document Event, Document
  Clause, Document Fact, Extraction Proposal) and for cron and event runs that have no caller.
- `workspace-roles.md` states which fields each route writes, so a workspace that restricts a field knows which
  routes its members lose.
- The security matrix's viewer and admin probes pass unchanged; a new probe shows a member with update on
  Contract but a field restriction on `status` is refused by `renewal-decide` with 403.

*Approach.* One route at a time, starting with the ones a viewer could already reach (renewal-decide,
approval-decide, obligation-update), then the rest. Where a route must write both a member-owned object and an
app-only one (a decision plus its audit event), the member write goes first and the audit event follows; a failed
member write records nothing.

*Risk.* A front component runs as member ∩ app, and so does a route's default client; if the app role lacks a
permission the member has, the write fails. The role grants update on every object a route writes today, so no
grant changes are expected, and the matrix will show any that are.

### TR-4 One shipped workflow proven end to end with API keys refused (Must)

*Finding.* The approval and NDA workflows pass `workflowActionTriggerSettings`; since 7 December a run started by
a member carries that member in the run context and counts as a person, but no run has been exercised with
`ROUTES_ACCEPT_API_KEYS=false`.

*Acceptance.*

- In the test workspace with the flag off, a member triggers the request-approval workflow on a contract from the
  UI (or the workflows API as that member); an Approval is created, the audit event names the member, and the
  decision route then works for the assigned approver.
- The same for the NDA self-service workflow.
- `security-matrix.mjs` gains the two runs as probes, so the proof repeats.

### TR-5 Cascades and retention match what the audit story claims (Should)

*Finding.* Destroying a contract cascades to approvals, obligations, signature requests, proposals, clauses and
facts (versions now refuse); the health check verifies that object lock is enabled, not that a default retention
is set.

*Acceptance.*

- Approval and Signature Request use `RESTRICT` on their contract relation, so a contract with decisions or a
  signature in flight cannot be destroyed under them; obligations, proposals, clauses and facts cascade (they are
  derived or operational and are reproduced from the documents).
- The health check reads the bucket's `ObjectLockConfiguration.Rule.DefaultRetention` and reports its mode and
  period; a lock-enabled bucket without a default retention is reported as "not retained".

### PF-1 The IO layer takes its client, so it can be tested (Must)

*Finding.* Every orchestrator and route constructs `new CoreApiClient(...)` inside the function, so the five
services, `recordDocumentEvent`'s write path, `applyProposal`, `findCandidates`, `describeActor` and every
handler are untestable without module mocking.

*Acceptance.*

- Each `*.service.ts` and each utility that performs IO takes `client` as its first argument (as `applyProposal`
  and `findCandidates` already do); routes construct the clients and pass them in.
- A fake client in `src/__tests__/fakes/` answers queries from an in-memory table and records mutations; each
  service has a spec that drives it with the fake and asserts what was written (the rows, the batches, the order
  of create before delete, the event on failure).
- Coverage for `src/clauses/*.service.ts` and `src/utils/*` with IO reaches 80 percent of lines.

### PF-2 One end-to-end test of the clause pipeline (Must)

*Finding.* The route integration tests exercise clause routes only for 400, 404 and 409 on empty or unknown ids.

*Acceptance.*

- Against the test instance: sign an upload, PUT `buildNumberedDocx()` (the existing fixture builder), create the
  version, wait for indexing, then assert `clauses/find` returns the fixture's paths and headings, `entities/find`
  returns its parties and dates, `contracts/digest` with the stub provider answers 409 and with a fake OpenAI
  endpoint (a tiny local server the test starts, pointed at by `AI_BASE_URL`) writes a digest and proposals, and
  `clauses/diff` between two uploads reports the one changed clause.
- The test runs in CI's integration job (on demand) and locally in under five minutes.

### PF-3 The client schema snapshot uses only public SDK surface (Should)

*Finding.* `scripts/client-schema.mjs` reads `dist/core/generated/schema.graphql` inside the SDK package.

*Acceptance.* The script resolves the generated directory through the constant `twenty-client-sdk/generate`
exports, and CI's integration job generates the client from the test instance instead of restoring the snapshot
(the snapshot stays for the push job and for offline work). A unit test proves `restore` from the committed
snapshot typechecks the app.

### PF-4 Bulk and single inputs mean what they say (Should)

*Finding.* `approval-request` accepts `records[]` from a bulk selection and acts on the first only.

*Acceptance.* With a selection of n contracts the route creates one approval per contract and returns a
per-record summary, or it declares a single-record input and refuses a selection of more than one with 400. One
of the two, decided by whether the Approvals panel will offer bulk requests (it does not today: single).

### PF-5 File naming follows the guidance (Could)

*Finding.* `.front-component.tsx`, `all-<plural>.ts` views, a `roles/` folder, kebab-case component names.

*Acceptance.* Files renamed with `git mv`; no behaviour change; the develop-app skill's structure check passes.

### DM-1 Matter members are relations, not comma-separated emails (Should)

*Finding.* `matter.membersAllowed` and `membersBlocked` are text fields of emails; row-level rules by Matter are
the platform's wall mechanism and these fields duplicate it badly.

*Acceptance.* Either the two fields are removed and `workspace-roles.md` documents the row-level rule that
replaces them, or they become `ONE_TO_MANY` relations to WorkspaceMember through a small `MatterMember` object
with a role select (allowed, blocked). Decision deferred to the conversation with Twenty about row-level rules
on the Organization licence; the requirement is that one of the two ships and the text fields go.

### DM-2 Audit events name their actor by relation (Should)

*Finding.* `documentEvent.actor` is text and the member id is buried in `detail`.

*Acceptance.* A `MANY_TO_ONE` relation `actorMember` to WorkspaceMember (`SET_NULL`), written wherever
`describeActor` resolves a member; `actor` text stays for display and for runs with no member ("application",
"Email intake"). A backfill script moves `detail.actorMemberId` into the relation for existing events without
changing their hashes (the hash covers `actor` and `detail`, not the relation).

### DM-3 Aliases are a list (Could)

*Finding.* `documentEntity.aliases` is a pipe-joined text field.

*Acceptance.* An `ARRAY` of text (or `MULTI_SELECT` if the platform's array support is not mature); readers and
writers updated; a backfill splits the existing values.

### DM-4 App events appear in the record timeline (Could)

*Finding.* The app writes no timeline activity, so a contract's Twenty timeline does not show uploads, decisions
or model writes.

*Acceptance.* Each Document Event of a user-facing type (version created, decision, renewal, merge) also
creates a timeline activity on the contract through the platform's supported mechanism; the hash chain remains
the record of truth and the activity carries the event's sequence number. Pending confirmation with Twenty that
apps may create timeline activities.

### QA-1 Front-end residue (Could)

- Optimistic updates on accept and reject so a list of sixty proposals does not refetch four queries per click.
- The blank widget title on standalone pages (`title: ' '`) replaced once the platform allows a titleless widget
  (upstream ask to file).
- A runtime check, in both colour schemes, that the presigned download link works from inside the sandbox; if it
  does not, the editor's copy-link pattern.

## Order and effort

| Order | Requirements | Effort | Why this order |
| --- | --- | --- | --- |
| 1 | TR-1, TR-2, PF-4 | half a day | Small, bounded, each closes a sentence in the security overview |
| 2 | PF-1, PF-2 | one day | Testability first, so TR-3 can be done with tests behind it |
| 3 | TR-3, TR-4 | one day | The change a Twenty engineer would raise first in a call; proven by the workflow run |
| 4 | TR-5, PF-3, DM-2 | half a day | Mechanical once 1 to 3 are in |
| 5 | DM-1, DM-3, DM-4, PF-5, QA-1 | as decided | Two of these are questions for Twenty; hold until that conversation |

## Risks, open questions and assumptions

- **Field-level rules and the app role.** TR-3 assumes a member's write through the app's default client is
  judged by the member's role intersected with the app's. If Twenty applies only the app role to that client in
  some path, TR-3 would widen access rather than narrow it; the matrix probe for a field-restricted member is the
  guard, and it must fail before the change and pass after.
- **Timeline activities from apps.** DM-4 depends on a platform capability that may not exist for apps yet.
  Ask before building.
- **Row-level rules on the Organization licence.** DM-1 depends on the licence conversation; the text fields
  should not be redesigned twice.
- **Backfills on the dev repository.** DM-2 and DM-3 rewrite existing rows; each backfill is idempotent and
  reports counts, and runs after the integration tests pass, as the matter backfill did.
- **Assumption.** No requirement here changes what a user sees, except TR-1's proposal instead of a silent link,
  and TR-3's more precise refusals.
