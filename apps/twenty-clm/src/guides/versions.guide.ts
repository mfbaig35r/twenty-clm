import { type Guide } from 'src/types/guide';

export const versionsGuide: Guide = {
  key: 'versions',
  title: 'Work with versions and documents',
  summary:
    'When someone uploads, downloads, edits, compares or sends a contract document.',
  body: `Every document is a version on the contract's **Versions** tab. A stored version never changes: each upload, generated draft, editor save and signed copy is a new one, with its own fingerprint.

- **Upload new version** adds your own draft; **Upload counterparty paper** adds what the other side sent. Word, PDF and text files are accepted.
- **Download** prepares a link, then **Open file** opens it.
- **Verify** re-checks the stored file against its fingerprint.
- **Counterparty copy** makes a version safe to send: internal comments are removed and tracked changes kept. A comment is internal when its author starts with [Internal] or the Word add-in marked it. It is offered on Word versions that are not already exported or signed.
- **Compare clauses between versions** shows what was added, removed, changed or renumbered between two versions.

To edit in the browser, open the **Editor** tab and click **Open in editor**, or **Copy editor link** and paste it into a new tab. The link lasts ten minutes and each save becomes a new version. Signed versions open read-only.

In Word, the Twenty CLM add-in can search contracts, **Open in Word**, **Save as new version** and **Compare** with an earlier version (Compare needs desktop Word).`,
};
