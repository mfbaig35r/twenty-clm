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
- Done 9 December: `scripts/client-schema.mjs` locates the generated schema through `GENERATED_CORE_DIR` from
  `twenty-client-sdk/generate`. The fast CI job keeps restoring the client from the committed snapshot, because
  it runs without a Twenty; the snapshot has to be refreshed (`yarn client:snapshot`) after any apply that adds
  an object, field or select option, or CI typechecks against yesterday's schema (it did, twice, today). The
  dispatch-only integration job generates its client from the instance it starts.
- Done 9 December: `approval-request` acts on every selected record and answers with a line per record.
- Done 9 December: front components carry the `.front-component.tsx` suffix and the "all" views are named by
  plural (`all-contracts.ts`); the platform updates both in place, nothing destroyed. No `roles/` folder: the app
  ships no roles, since a marketplace app cannot ship member-assignable ones; `infra/setup-workspace-roles.mjs`
  creates them per workspace.

## Larger

- Done 9 December for the passes: the index, type, parties, obligations, digest and facts services, the event
  recorder and the model-call sink take the platform client as a trailing parameter (the app's client by
  default), and the index service takes the bytes loader too. `src/__tests__/fake-core-client.ts` is an in-memory
  stand-in that answers typed selections with connection shapes, and `pipeline.e2e.spec.ts` runs index, type,
  digest and diff through it on a synthetic agreement: six clauses cut, the count written last, a rules type never
  overwritten by the model, a cited proposal that leaves the field alone, a word diff that finds the edit. Routes
  still build their own clients; they are thin over the services, and the matrix covers them live.
- Data model, still open, with the reasoning as of 9 December: Matter's `membersAllowed` and `membersBlocked`
  are read by nothing in the app (the wall itself is a row rule the workspace sets on the roles), so a relation
  would promise an enforcement that does not exist; the right change is to say so in their descriptions or drop
  them, a product call. Document Event already carries `actorMemberId`; a relation would add a sixth
  WorkspaceMember relation to the five the same review counts against the app, so the two asks pull against each
  other and want one decision. Done 15 December: Document Fact's pipe-joined `aliases` text is now `otherNames`,
  an array field (Twenty refuses a type change in place, so a new field, a copy of the 167 stored values in one
  checked transaction, then the old field removed; an array field cannot be searchable, and nothing searched it). Timeline
  activities on events would surface the CLM history in Twenty's own timeline and need a look at what an app may
  write there.
- Done 9 December: the eleven routes that change a workspace object write it as the caller (`callerClient` and
  `asCaller`), with the app writing only the records that follow; the probe remains on the nine routes that act on
  a record without writing it (versions, clauses, upload URLs, the preview, a proposal rejection). Verified with
  the security matrix (roles repaired first: they had pointed at pre-reinstall object ids since 8 December) and
  T8 and T9 on the test instance.
- Done 9 December, in part: with `ROUTES_ACCEPT_API_KEYS` off, an NDA request created by a member ran the shipped
  NDA self-service workflow end to end (draft generated from the house template as v1, approval opened, contract
  Pending approval, model passes and auto-accept on the draft, workflow run Completed). The manual "Request
  approval" workflow has no API to start it, so its action was exercised through the route as a member; a run from
  the record page, where the member rides in the run context, is still a thing to click once in the UI.
- Done 9 December: approvals, obligations and signature requests refuse a contract destroy (RESTRICT, as
  versions already did; proposals, clauses and facts still follow their parent, being derived); the health check
  warns when the signed bucket has no default retention of at least seven years; the Legal library no longer
  lists document versions, clauses or facts, which are reached from the contract; Extraction proposals stays,
  since it is a review queue a person works through, not derived data (removed and put back the same evening).
  The test for a sidebar entry, written down after getting it wrong once: remove it when the object is only ever
  read in its parent's context; keep it when anyone works the list as a queue or searches it as a whole. A
  repository-wide clause browser would pass the second test and does not exist yet; the clause search tool is
  the agent's answer to it, the UI has none.
- Front end, still open: optimistic updates (every action refetches; a UI change across twelve components that
  wants a screenshot pass, not a late-night edit), the blank widget title workaround on standalone pages
  (`title: ' '`, a platform limitation worth an upstream ask), and a runtime check of the presigned download link
  from inside the sandbox.
