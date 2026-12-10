# Workspace roles

Twenty does not let a marketplace app ship roles that members can hold; those belong to the workspace
(`docs.twenty.com/developers/extend/apps/config/roles`, "Roles outside the workspace Custom application").
So the four CLM roles are created once per workspace by an admin, with `infra/setup-workspace-roles.mjs`.
It is idempotent: it finds roles by label and re-applies the object grants.

```
TWENTY_URL=https://your-twenty TWENTY_TOKEN=<admin token> node infra/setup-workspace-roles.mjs
```

| Role | Reads | Writes | Deletes |
| --- | --- | --- | --- |
| Attorney | everything | contracts, obligations, approvals, signature requests, clauses, templates | no |
| Approver | everything | approvals | no |
| Legal Ops | everything | every CLM object including routing rules and matters | soft delete on CLM objects |
| Contract viewer | everything | nothing | no |

Soft delete is the GraphQL `delete<Object>` mutation; REST `DELETE` is a destroy, which no CLM role gets.
The app's routes check the caller's role before acting (`docs/security-matrix.md`): a member who cannot update a
contract cannot upload to it, generate a draft, request approval or decide its renewal, whatever the UI shows.

The app's own function role reads only the CLM objects, Company, Person and the member directory; a front
component runs as the member intersected with that role, so a member sees at most what they could see anyway.
An approval step is decided by its assigned approver; an administrator may decide it in their place.

Document Versions are app-write-only whatever the role grants (`disabledObjectPermissionActions` on the object);
people create them only through the Versions panel, the Word add-in, the editor and the template generator.

Row-level rules (ethical walls by Matter) and field-level restrictions are configured on these same roles by
the workspace once it holds a Twenty Organization licence; the app cannot ship them. Document Versions, Document
Clauses and Document Facts carry the contract's matter (copied at write time, `node infra/backfill-matter.mjs` for
rows written before), so a wall set on Contract by Matter can be set on those three objects too, and walled text
stops surfacing through clause search, facts and the clause tools. Routes that change a contract, obligation,
approval, template, company or person write it as the caller, so object-level, row-level and field-level rules all
apply at the write. Routes that only act on a record without writing it (versions, clauses, upload URLs, previews,
rejections) check object-level and row-level update rights with a probe and do not see field-level restrictions.

Workspace-wide routes (clause and label backfills, facts refresh, re-index, auto-accept and its revert, and the
daily sweeps when started by hand) are for administrators: the app tests whether the caller may read its own
settings, which Twenty grants to roles holding the Workspace Apps permission. The Attorney, Approver, Legal Ops and
Contract viewer roles here do not hold it.
