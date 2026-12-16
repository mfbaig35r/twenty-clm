import { posix } from 'node:path';

const SYSTEM_FILE =
  /^(\.DS_Store|Thumbs\.db|desktop\.ini|\._.+|~\$.+|\.~lock\..+#|\.localized)$/i;
const UNREAD_FORMATS = new Set(['.doc', '.rtf', '.odt', '.pages', '.wpd']);
export const MAX_BYTES = 100 * 1024 * 1024;

export const DOCX_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Whether a file is imported, as what, and if not, why. Only Word documents and PDFs are imported: they are what
 * the clause layer reads. Every other file is skipped with a reason a person can act on.
 */
export const classify = (
  relativePath: string,
  size: number,
  isSymbolicLink = false,
):
  | { kind: 'docx' | 'pdf'; contentType: string }
  | { kind: 'skip'; reason: string } => {
  const base = posix.basename(relativePath);
  const ext = posix.extname(base).toLowerCase();
  if (isSymbolicLink)
    return { kind: 'skip', reason: 'symbolic link, not followed' };
  if (SYSTEM_FILE.test(base)) return { kind: 'skip', reason: 'system file' };
  if (size === 0) return { kind: 'skip', reason: 'empty file' };
  if (ext !== '.docx' && ext !== '.pdf')
    return {
      kind: 'skip',
      reason: UNREAD_FORMATS.has(ext)
        ? `${ext} cannot be read yet: save it as .docx or PDF and run again`
        : `not a Word document or PDF (${ext || 'no extension'})`,
    };
  if (size > MAX_BYTES) return { kind: 'skip', reason: 'larger than 100 MB' };
  return ext === '.pdf'
    ? { kind: 'pdf', contentType: 'application/pdf' }
    : { kind: 'docx', contentType: DOCX_TYPE };
};
