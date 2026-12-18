import { type Guide } from 'src/types/guide';

export const signaturesGuide: Guide = {
  key: 'signatures',
  title: 'Signatures',
  summary:
    'When someone asks how to send a contract for signature or record a signed copy.',
  body: `Sending for e-signature is not built yet. The Docusign connector does not exist, so nothing sends envelopes or tracks them.

What exists today:

- **Signature requests** in the sidebar records a request by hand: its provider, status and envelope id.
- The contract's status can be set by hand on its **Home** tab (for example to Signed or Active).
- A signed copy can be stored as a version by uploading it on the **Versions** tab. Marking a version as the signed copy is for administrators, through the app's API or a migration.

Until the connector exists, send for signature in your e-signature tool, then upload the signed copy and set the status.`,
};
