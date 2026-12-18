import { type Guide } from 'src/types/guide';

export const setupAndMaintenanceGuide: Guide = {
  key: 'setup-and-maintenance',
  title: 'Set up and maintain the CLM',
  summary:
    'When an administrator asks how to configure the app, keep it healthy, or what to check regularly.',
  body: `Settings live under Settings, Apps, Twenty CLM, **Setup**. Each group saves on its own; secrets can be replaced but not read back.

- **Document storage**: the buckets for versions and signed copies and their credentials. Without them nothing can be uploaded.
- **Browser editor**: the document server for the **Editor** tab.
- **Renewals and intake**: the renewal alert lead time, the NDA self-service cap, and inbound email.
- **Audit log**: the secret that signs the daily export.
- **AI extraction**: the provider, model and key used to read documents.
- **Metadata from documents**: **Our legal entities** (your own company names, so the app can tell the counterparty from you; set this before reading any documents) and auto-accept.

Regular upkeep:

- **Routing rules**: every kind of request should have a rule with someone to assign.
- **Counterparties**: merge duplicate companies and people the documents created.
- **Review** tabs and **Extraction proposals**: work through waiting proposals so fields stay complete.
- **Obligations**: watch overdue items; contracts without an end date get no renewal alerts.
- **Overview** and **Metrics**: the pipeline, approvals waiting, deadlines, and the **Model activity** tab for what reading documents costs.
- **Audit log**: every action is recorded and exported daily to write-once storage.`,
};
