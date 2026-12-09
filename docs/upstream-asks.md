# Upstream asks for Twenty

Four changes to the apps platform that would remove the workarounds in this repository. Each is written as an
issue, ready to open on the Twenty repository or to send to the team directly. Observed on `twenty-sdk` 2.66.0
and the matching `twenty-app-dev` image, December 2026.

---

## 1. Let an app embed an external editor on a record page

**Problem.** A front component's iframes and popups run with a `null` origin (`sandbox` without
`allow-same-origin` and without `allow-popups-to-escape-sandbox`), and pages served from the app's `/s/`
routes carry a sandboxing CSP. The `IFRAME` page-layout widget is not sandboxed but takes a static URL with no
record context. So an app cannot show a document editor (OnlyOffice, Collabora, a PDF viewer) inside the
record page for the record being viewed.

**What we do today.** The Editor tab hands out a link; the editor opens in its own tab with its signed
configuration in the URL fragment.

**Ask.** Either of:

- Templated URLs for the `IFRAME` widget, with the record id and selected field values available as
  placeholders (`{{record.id}}`), so the widget can point at `https://docs.example.com/open?record={{record.id}}`.
- `allow-popups-to-escape-sandbox` on front-component iframes, so a component can open an external page in a
  normal top-level browsing context.

The first is the better fit for a record page; the second is the smaller change.

---

## 2. Position front-component popups against the right box, and let them leave the widget

**Problem.** The renderer wraps each widget in an element with `contain: layout`, which becomes the containing
block for absolutely positioned descendants, while floating-ui inside the worker measures against the host's
outer container. Every `twenty-ui` `Select` and `Dropdown` opened from a front component lands one
widget-offset away from its trigger, off-screen in the record side panel. The wrapper also clips overflow, so
a popup taller than the widget (a calendar) is cut off.

**What we do today.** Each popup is portalled into a `position: relative` host beside its own trigger, and the
date picker opens inline and grows the widget.

**Ask.** A host-level portal target for front-component popups (the renderer owns the host document, so it can
offer a positioned layer above all widgets), or at least a documented, stable containing block that
floating-ui can measure. Reproduction: any `twenty-ui` `Select` in a `FRONT_COMPONENT` widget, opened from the
record side panel.

---

## 3. Carry an API key's role into logic functions

**Problem.** When an HTTP route is called with an API key, the run has no `userWorkspaceId` or
`workspaceMemberId`, and the default `CoreApiClient` acts with the application's role rather than the key's.
The docs say a person's call is "their role intersected with your application's"; a key's call is the
application's role alone. Headers are not forwarded to the function, and Twenty strips its own tokens, so the
function cannot re-check the key either. An app therefore cannot authorize API-key callers against workspace
roles inside its routes.

**What we do today.** Mutating routes refuse API keys unless the workspace sets a variable, and members are
checked with an empty update in their own context.

**Ask.** Treat an API key like a person for the default client: its role intersected with the app's. And expose
the key's identity in the run context (`apiKeyId`, `roleId`) so audit events can name it.

---

## 4. Let navigation items point at dashboard layouts

**Problem.** `definePageLayout` accepts `type: 'DASHBOARD'` and the chart widgets work beautifully over custom
objects, but a `PAGE_LAYOUT` navigation menu item is rejected with "must reference a STANDALONE_PAGE page
layout", and there is no way for an app to create the dashboard record that would list it under Dashboards.

**What we do today.** A `STANDALONE_PAGE` with a `GRID` tab, which renders the same charts.

**Ask.** Allow `PAGE_LAYOUT` navigation items to reference a `DASHBOARD` layout, or let an app ship a dashboard
record bound to its layout so it appears in the Dashboards list.

---

---

## 5. A vector field type

**Problem.** Apps can declare text, JSON and string-array fields, and the server manages a `TS_VECTOR` for
full-text search, but there is no field that holds an embedding and no filter or ordering by similarity.
pgvector is not in the reference image. An app that wants semantic retrieval over its documents has to run a
second database beside Twenty, with its own tenancy and permissions.

**Ask.** A `VECTOR` field type with a declared dimension, a nearest-neighbour filter or `orderBy` by distance
on the typed clients, and pgvector in the reference images. Record permissions would then apply to
embeddings for free. Details in `docs/spike-vectors-in-twenty.md`.

## Smaller notes

- Validation rules are "only enforced in workspaces where the feature is available", with no visible flag.
  Which editions enforce them, and can a workspace see whether they are on?
- Field names `field` and `events` are reserved on custom objects; the error says so at apply time, but a list
  in the docs would save a round trip.
- Marketplace apps cannot ship member-assignable roles, so every install needs a script. A role that the app
  declares and the workspace admin can choose to make assignable would close that gap.

## 6. Full-text search through the filter API and the generated client

What we hit: every searchable text field gets a `searchVector`, and the record page's command menu ranks clauses
by it. From a logic function there is no way to use it. The GraphQL filter rejects the `search` operand on
`searchVector` ("Allowed operators: eq, neq, is"), the REST `search=` parameter is not reachable without
forwarding credentials, and the generated client does not expose the global `search` query. Our `find_clauses`
tool therefore matches patterns with `ilike`, unranked.

What would help: accept `{ searchVector: { search: "..." } }` in object filters (the operand exists in the
schema), or expose `search` in the generated client. Either gives apps ranked retrieval over their own objects
without a second datastore.

## 7. The generated SDK client layer goes stale after an apply that adds objects

What we hit: after `twenty app apply` created two new objects (and later a new relation field) and functions
using them, the functions failed at runtime with "type `Query` does not have a field `documentClauses`". The
stored SDK client archive (`FileFolder.GeneratedSdkClient`) and the local SDK layer were not regenerated:
`isSdkLayerStale` was false, and `downloadArchiveBufferOrGenerate` only generates when the archive is missing.
Setting the flag in the database did not help because the flat application comes from the workspace cache.
Deleting the archive directory and the `/tmp/logic-function-executor-tmpdir/sdk/...` layer forced a rebuild.

What would help: mark the layer stale (and invalidate the cache) whenever an apply changes the workspace's
object or field metadata, or regenerate the archive as the last step of every apply.

## 8. `first` is silently clamped to 200

What we hit: `documentClauses(first: 1000)` returns 200 rows and `pageInfo.hasNextPage: true`. Nothing in the
response or the generated client's types says so; a caller that does not read `pageInfo` believes it has the
whole list. We shipped four model passes that way and only noticed when a 1,499-clause document produced a
digest that stopped at clause 200.

What would help: either an error when `first` exceeds the maximum, or the maximum in the generated client's
documentation and a `pageAll`-style helper in `twenty-client-sdk`.

## 9. A side-effect-free permission check for logic functions

What we do: before a route writes as the application, it issues an empty update of the target record in the
caller's context and reads the outcome: a permission error means no, a no-op means yes. Twenty applies the role
check before touching anything, so it is sound for object-level and row-level rules, but it is a mutation used as
a question. It may bump `updatedAt`, raise an `updated` database event other functions and workflows then have to
ignore, and it cannot see field-level restrictions.

What would help: `client.can('update', 'contract', id)` (or the same through the metadata API) returning the
effective object, row and field permissions of the calling member for one record, with no write.

## 10. Recreating an entity under the same source path leaves it without a build

What we hit: after changing the universal identifiers of 25 logic functions and 6 front components (their
source paths unchanged), one `twenty app apply` reported 56 creates and 56 deletes and succeeded, but every
recreated function then failed with `Logic function execution failed ... File not found`. The delete of the old
entity removed the built file at `built-logic-function/<sourceHandlerPath>.mjs` after the create had uploaded
the same path. A second apply with no changes re-uploaded the build and everything ran.

What would help: order deletes before creates when a built path is shared, or key built files by entity rather
than by source path.


## 11. Publish an app's tool-triggered logic functions on the workspace MCP endpoint

The platform already serves an MCP server at `/mcp` with the caller's role applied, and an app already declares
agent tools with `toolTriggerSettings` on a logic function. Today those tools reach only the workspace's own
assistant: `tools/list` on `/mcp` returns the platform's record, metadata, workflow and view tools, and
`list_logic_function_tools` returns the workflow actions, but not the app's tools. An app that wants a headless
surface for Claude, ChatGPT or another client therefore has to run a second process that re-exposes its routes.

Letting an app opt a tool-triggered function into `/mcp`, with the function's own `inputSchema` and description
and the caller's role applied as it is for record tools, would remove that process for every app, and would let
a workspace's agent clients see the domain tools (`find_clauses`, `get_clause`) next to the platform's generic
ones. A flag on `toolTriggerSettings`, or a list on the application config, would both work.

Related: ask 6. A domain search tool is only as good as the search the filter API can express.

## 12. Distinguish a refused bearer and the rate limit from an outage in the status code

Two failures a client cannot tell apart today, measured on 2.66 against the app's `/s/` routes:

- A bearer that the server cannot decode (not a JWT at all, or a revoked token stored as such) answers **500**
  with the JSON-parse failure as the body (`Unexpected token ... is not valid JSON`). A well-formed token with a
  bad signature correctly answers 401 `UNAUTHENTICATED`; the undecodable one should answer the same.
- The per-app request budget (500 a minute) answers **500** rather than 429, with no `Retry-After`. Under a burst
  of 600 calls, 575 came back as 500 and the next call after the burst waited past 25 seconds.

A client that retries on 5xx and reports an outage is doing the right thing on the information given, and is
wrong both times: the bearer case is permanent and the rate-limit case is a timed wait. A 401 and a 429 with
`Retry-After` would let a client act on each without guessing. The CLM adapter now asks `currentWorkspace` with
the same bearer after a final 5xx to recover the first case; the second remains indistinguishable.
