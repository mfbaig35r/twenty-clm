import { type Guide } from 'src/types/guide';

export const draftingGuide: Guide = {
  key: 'drafting',
  title: 'Draft from a template',
  summary:
    'When someone wants a first draft generated from a template, or asks how NDA self-service works.',
  body: `A template is a Word file with placeholders. To set one up, open it under **Legal library**, **Templates**, then its **File** tab, and click **Upload .docx** (or **Replace .docx**). The tab shows each placeholder: green ones are filled from the contract, orange ones would come out empty.

To generate a draft:

1. Open the contract's **Versions** tab.
2. In the template row, keep **Match the contract type** or pick a named template.
3. Click **Generate draft**. The draft is stored as a new version, and a Requested contract moves to Draft.

The template row only appears when an active template has a file.

NDA self-service runs by itself on every new contract. When the type is NDA, the status is Requested, the value is at or under the NDA self-service cap (set in **Setup**) and an active NDA template exists, it generates the draft and opens an approval for the contract's owner.`,
};
