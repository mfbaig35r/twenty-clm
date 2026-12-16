import { getDocumentProxy } from 'unpdf';

import { paragraphsFromPdfPages } from 'src/clauses/paragraphs-from-pdf-pages.util';
import { type DocumentParagraph } from 'src/types/document-paragraph';
import { type PdfTextItem } from 'src/types/pdf-text-item';

/**
 * A PDF's paragraphs from its text layer. A scan without one yields none: that is the signal for OCR, not an
 * error.
 */
export const readPdfParagraphs = async (
  bytes: Uint8Array | Buffer,
): Promise<DocumentParagraph[]> => {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const pages: PdfTextItem[][] = [];
    for (let n = 1; n <= pdf.numPages; n += 1) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      pages.push(
        content.items.flatMap((item) =>
          'str' in item
            ? [
                {
                  str: item.str,
                  x: item.transform[4],
                  y: item.transform[5],
                  width: item.width,
                  height:
                    item.height ||
                    Math.hypot(item.transform[2], item.transform[3]),
                },
              ]
            : [],
        ),
      );
      page.cleanup();
    }
    return paragraphsFromPdfPages(pages);
  } finally {
    // The serverless pdf.js build has no destroy() on the document; the loading task releases it.
    await pdf.loadingTask.destroy();
  }
};
