# Review backlog, 7 December 2026

Four read-only reviews were run on 7 December from the perspective of the Twenty core team: platform idioms
against the guidance in `.agents/skills/develop-app`, code quality, security and data model, and the front
end. The blockers and the should-fix items are done (see the commits of 7 December). This is what remains,
with the reasoning, so the list is a decision rather than an omission.

## Medium

- Done 9 December: inbound email intake matches the sender's company by exact host, offers it as a candidate in
  the request's summary and audit event instead of linking it, and the webhook signature covers the workspace id
  (`<workspaceId>\n<raw body>`; a body-only signature is accepted only when the id came from inside the body).
- Done 9 December: both completion functions abort at their own limit (120 s, `COMPLETION_TIMEOUT_MS`) and the
  failure names the limit on the model-call event.
- `scripts/client-schema.mjs` reads the SDK package's `dist` path for the generated schema; the exported
  directory constant from `twenty-client-sdk/generate` is the public way, and CI could generate the client from
  the test instance it already starts instead of the snapshot.
- Done 9 December: `approval-request` acts on every selected record and answers with a line per record.
- File naming the guidance prefers: a `.front-component.tsx` suffix, `all-<plural>.ts` view files, a `roles/`
  folder.

## Larger

- The IO layer constructs its own `CoreApiClient` inside each function, so the orchestrators and the routes
  have no unit tests and the index → type → digest → diff path has no end-to-end test. Injecting the client is
  mechanical but touches every pass and route.
- Data model: Matter's `membersAllowed` and `membersBlocked` are comma-separated emails in text fields;
  Document Event's `actor` is text with the member id in the detail; Document Fact's `aliases` is a pipe-joined
  string; WorkspaceMember carries five relations from this app; the app writes no timeline activity when it
  records an event. Each is a field change with a backfill.
- Done 9 December: the eleven routes that change a workspace object write it as the caller (`callerClient` and
  `asCaller`), with the app writing only the records that follow; the probe remains on the nine routes that act on
  a record without writing it (versions, clauses, upload URLs, the preview, a proposal rejection). Verified with
  the security matrix (roles repaired first: they had pointed at pre-reinstall object ids since 8 December) and
  T8 and T9 on the test instance.
- The shipped approval and NDA workflows accept the member from the run context since 7 December, but no run
  has been exercised end to end with API keys refused on member routes.
- Destroying a contract still cascades to approvals and obligations (versions now refuse); the health check
  verifies that object lock is enabled but not that a default retention is set; the Legal library shows a
  navigation entry for every app-written object.
- Front end: optimistic updates (every action refetches), the blank widget title workaround on standalone pages
  (`title: ' '`), and a runtime check of the presigned download link from inside the sandbox.
