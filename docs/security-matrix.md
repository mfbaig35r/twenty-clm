# Security matrix

`infra/security-matrix.mjs` is the permission and storage test from the build plan's testing strategy. It runs
against the dev workspace in a few minutes and prints a table plus a list of findings. Run it before each gate
and after any change to roles, routes or storage.

```
node infra/security-matrix.mjs
```

On first run it mints one API key per CLM role (Attorney, Approver, Legal Ops, Contract viewer), which needs the
roles to allow API keys; the script flips that flag. Keys are cached in `infra/.twenty-role-keys.json`
(git-ignored). A real Contract viewer member, `clm-viewer@apple.dev`, exists in the dev workspace for the
person path; its credentials sit in the same file.

## What it checks

| Area | Probe | Expected |
| --- | --- | --- |
| Objects | each role key: list, create, update, soft delete on all ten CLM objects | the table in `workspace-roles.md`; versions and events writable by nobody but the app |
| Routes, anonymous | `POST /s/alerts/run` without a token | 403 |
| Routes, API keys | viewer and attorney keys on `/s/renewals/decide`, `/s/storage/sign-upload` with `ROUTES_ACCEPT_API_KEYS` off, then on | 403 off; 200 on (policy, see below) |
| Routes, people | a Contract viewer member, then the admin | viewer 403 on writes and 200 on downloads; admin 200 |
| Route gates | viewer and admin on a per-version model route with an unknown version, the clause backfill, the daily sweep started by hand, and a version create with another contract's storage key | viewer 403 on backfill and sweep; admin 404, 200, 200; the foreign storage key 403 for both |
| Presigned URLs | a good download, a tampered signature, a URL that expired | 200, 403, 403 |
| Object lock | delete a locked version, overwrite a locked key, read the original | refused, allowed as a new locked version, original intact |
| Validation rules | contract with no title, contract ending before it starts, over REST | rejected where the feature is on |

## Result on 4 December 2026

Everything passes except the validation rules. The roles behave as documented, the app-only objects cannot be
written by any role, anonymous calls are refused, tampered and expired presigned URLs are refused, the
object-locked bucket keeps every version readable and refuses deletes.

## Result on 6 December 2026

Re-run after the app role gained update and soft delete on Company and Person (needed for confirmed counterparty
merges, see `consolidation.md`). Same outcome as on 4 December: every role probe as documented, app-only objects
writable by nobody but the app, anonymous and API-key calls refused on member routes, presigned URL tampering and
expiry refused, object lock intact. The two validation-rule findings remain a property of the dev image.

## How route authorization works

Routes that change a workspace object (a contract, obligation, approval, template, company or person) write it
with the caller's own client (`callerClient`), so Twenty applies the caller's role, including any row rule, at the
write itself and nothing is touched that the write does not touch; a refusal becomes 403 and the route changes
nothing. The app's client writes only the app-owned records that follow (the proposal, the audit event, the
version). Routes that write no workspace object but still act on one (storing a version, cutting clauses, issuing
an upload URL, previewing a decision, rejecting a proposal) ask Twenty whether the caller may update the record by
issuing an empty update in the caller's context (`assertCallerCanUpdate`); that probe moves the record's
`updatedAt`, which is upstream ask 9. Either way the workspace roles stay the single source of truth.

Twenty gives a run triggered by an API key no person behind it, and the default client then carries the app's
role rather than the key's, so that check cannot see the key's role. Mutating routes therefore refuse API keys
unless the workspace sets `ROUTES_ACCEPT_API_KEYS` to `true`. The dev workspace sets it, because the seed and
exercise scripts drive the routes with a key. A production workspace should leave it empty unless it runs a
trusted integration, and then treat that key as holding the app's role.

## Known limitations

- **Validation rules are not enforced on this dev image.** Twenty's docs say rules are only enforced where
  the feature is available, and no matching feature flag is exposed to the workspace. The request form enforces
  the same rules client side; REST writes do not. To confirm with Twenty which editions enforce them.
- **REST `DELETE` is a destroy.** Roles get soft delete, which is the GraphQL `delete<Object>` mutation. Legal
  Ops can soft delete and cannot destroy, as intended; a client that only speaks REST cannot delete at all.
- **API keys hit Twenty's rate limit** at 100 requests a minute, so the script paces itself and waits out 429s.

## Upstream asks

- A route should be able to learn an API key's role, or run its default client as the key, so API keys can be
  authorized the same way people are.
- Validation rules: which editions enforce them, and whether a workspace flag can switch them on.
