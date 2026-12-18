import { type Guide } from 'src/types/guide';

export const reviewExtractedValuesGuide: Guide = {
  key: 'review-extracted-values',
  title: 'Review values read from documents',
  summary:
    "When someone asks how to fill a contract's fields from its document, or how to accept or reject proposed values.",
  body: `The app reads each document and proposes values for the contract's fields (title, type, counterparty, dates, notice period, value, governing law, and a status suggestion). Nothing is written until a person accepts it.

On one contract:

1. Open its **Review** tab. Counterparty and migrated versions are read automatically; for another version, pick it and click **Extract**.
2. Each proposal shows the current value and the proposed one, its confidence, the passage it came from, and whether it was **Verified in clause**.
3. Click **Accept** to write it into the field or **Reject** to set it aside. Accepting a counterparty the workspace does not have yet adds it.

Decided proposals move under **Decided**. Every decision is in the contract's **History**.

**Extraction proposals** in the **Legal library** lists every proposal in the workspace. For a whole migration, use the run's **Values** tab to check a sample and accept the rest of a field at once.

Administrators can let confident values fill empty fields by themselves: **Setup**, **Metadata from documents**, **Auto-accept into empty fields**, with a confidence floor.`,
};
