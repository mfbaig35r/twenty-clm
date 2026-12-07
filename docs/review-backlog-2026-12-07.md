# Review backlog, 7 December 2026

Four read-only reviews were run on 7 December from the perspective of the Twenty core team: platform idioms
against the guidance in `.agents/skills/develop-app`, code quality, security and data model, and the front
end. The blockers and the should-fix items are done (see the commits of 7 December). This is what remains,
with the reasoning, so the list is a decision rather than an omission.

## Medium

- Inbound email intake links the counterparty by a substring match on the sender's domain, and the workspace
  id travels unsigned in the query string. Exact host match, no automatic link without a person's confirmation,
  and the workspace id inside the signed material.
- The two completion functions have no request timeout of their own; a slow model is cut off by the platform's
  outbound limit rather than by the app. `AbortSignal.timeout` on both, with the limit written on the event.
- `scripts/client-schema.mjs` reads the SDK package's `dist` path for the generated schema; the exported
  directory constant from `twenty-client-sdk/generate` is the public way, and CI could generate the client from
  the test instance it already starts instead of the snapshot.
- `approval-request` accepts a bulk `records[]` selection and acts on the first record only. Either every record
  with a per-record summary, or a single-record input.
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
- Authorization pattern: routes prove the caller's right with an empty update, then write as the app. The
  platform idiom is to write with the caller's own client for contracts, obligations, approvals, companies and
  people, and keep the application client for the app-only objects. Upstream ask 9 covers the probe's side
  effects; changing the writes is a day across every route.
- The shipped approval and NDA workflows accept the member from the run context since 7 December, but no run
  has been exercised end to end with API keys refused on member routes.
- Destroying a contract still cascades to approvals and obligations (versions now refuse); the health check
  verifies that object lock is enabled but not that a default retention is set; the Legal library shows a
  navigation entry for every app-written object.
- Front end: optimistic updates (every action refetches), the blank widget title workaround on standalone pages
  (`title: ' '`), and a runtime check of the presigned download link from inside the sandbox.
