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

Document Versions are app-write-only whatever the role grants (`disabledObjectPermissionActions` on the object);
people create them only through the Versions panel, the Word add-in, the editor and the template generator.

Row-level rules (ethical walls by Matter) and field-level restrictions are configured on these same roles by
the workspace once it holds a Twenty Organization licence; the app cannot ship them.
