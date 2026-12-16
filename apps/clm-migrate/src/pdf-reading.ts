import { extractText, getDocumentProxy } from 'unpdf';

// Fewer letters than this per page on average: an image of text, not text.
const SCAN_CHARS_PER_PAGE = 40;

/**
 * Whether a PDF has a text layer worth reading, or is a scan that needs OCR first; null when it cannot be opened
 * at all (damaged, or encrypted with a password).
 */
export const pdfReading = async (
  bytes: Uint8Array,
): Promise<{ reading: 'PDF_TEXT' | 'PDF_SCAN'; pages: number } | null> => {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
    try {
      const { totalPages, text } = await extractText(pdf, { mergePages: true });
      const letters = text.replace(/\s+/g, '').length;
      return {
        reading:
          totalPages > 0 && letters / totalPages >= SCAN_CHARS_PER_PAGE
            ? 'PDF_TEXT'
            : 'PDF_SCAN',
        pages: totalPages,
      };
    } finally {
      await pdf.loadingTask.destroy();
    }
  } catch {
    return null;
  }
};
