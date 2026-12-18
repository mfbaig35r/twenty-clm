import { type Guide } from 'src/types/guide';

export const gettingAroundGuide: Guide = {
  key: 'getting-around',
  title: 'Getting around',
  summary:
    "When someone is new to the CLM or asks where something is: the sidebar, a contract's tabs, and what each role may do.",
  body: `Everything lives in two sidebar folders.

- **Contracts**: **Overview** (the pipeline and what needs a human), **Request a contract**, **Contracts** (every contract), **Approvals**, **Obligations**, **Signature requests**, **Audit log**, **Metrics** and **Counterparties**.
- **Legal library**: **Templates**, **Clauses**, **Matters**, **Routing rules**, **Extraction proposals** and **Migrations**.

A contract's page has these tabs: **Home** (its fields), **Versions**, **Editor**, **Approvals**, **Obligations**, **Clauses**, **Review**, **History** and **Timeline**. In the side panel, the later tabs sit under **More**.

What people may do depends on their role:

- **Attorney** works contracts, obligations, approvals, signature requests, clauses and templates.
- **Approver** decides approvals.
- **Legal Ops** manages every CLM record except document versions.
- **Contract viewer** reads only.

Settings belong to administrators: anyone whose role has the Workspace Apps permission. They change the app's settings under Settings, Apps, Twenty CLM, **Setup**.`,
};
