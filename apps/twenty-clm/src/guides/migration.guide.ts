import { type Guide } from 'src/types/guide';

export const migrationGuide: Guide = {
  key: 'migration',
  title: 'Bring in existing contracts',
  summary:
    "When someone wants to import a shared drive or another CLM's export, or asks how to review an import.",
  body: `Imports run from a command-line tool, clm-migrate, run by an administrator against the workspace.

1. plan reads the folder (or a CSV export and its files) and says what would be imported, skipped and duplicated, without sending anything.
2. run imports Word documents and PDFs as contracts and accounts for every file.
3. ocr reads scanned PDFs; read then reads every imported document (clauses, facts and proposed values).
4. group, or the run's **Copies** tab, merges copies of one document and files amendments under their agreement.

Each import is a record under **Legal library**, **Migrations**:

- **Files** shows what became of every file, opening on what needs attention.
- **Copies** offers the merges and links to confirm.
- **Values** lets you check a sample of each field's proposed values, then accept the rest of that field at once.

Set **Our legal entities** in **Setup** before reading an import, or no counterparties are proposed.`,
};
