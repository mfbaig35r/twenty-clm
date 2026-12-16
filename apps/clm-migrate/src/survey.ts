import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { classify } from './classify.ts';
import { pdfReading } from './pdf-reading.ts';
import { type FoundFile, type SurveyedFile } from './types.ts';

/**
 * Reads each found file once: its SHA-256, and for a PDF whether it has a text layer. Files that will be skipped
 * are classified without being read beyond what the reason needs.
 */
export const survey = async (
  files: readonly FoundFile[],
  onProgress: (done: number) => void = () => {},
): Promise<SurveyedFile[]> => {
  const out: SurveyedFile[] = [];
  for (const file of files) {
    const verdict = classify(file.relativePath, file.size, file.isSymbolicLink);
    if (verdict.kind === 'skip') {
      out.push({
        ...file,
        sha256: null,
        contentType: 'application/octet-stream',
        reading: 'OTHER',
        pages: null,
        skipReason: verdict.reason,
      });
    } else {
      const bytes = new Uint8Array(await readFile(file.absolutePath));
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      const pdf = verdict.kind === 'pdf' ? await pdfReading(bytes) : null;
      out.push({
        ...file,
        sha256,
        contentType: verdict.contentType,
        reading: verdict.kind === 'docx' ? 'WORD' : (pdf?.reading ?? 'OTHER'),
        pages: pdf?.pages ?? null,
        skipReason:
          verdict.kind === 'pdf' && !pdf
            ? 'PDF could not be opened (damaged, or protected by a password)'
            : null,
      });
    }
    onProgress(out.length);
  }
  return out;
};
