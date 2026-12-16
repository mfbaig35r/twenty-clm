import { readPdfParagraphs } from 'src/clauses/read-pdf-paragraphs.util';
import { segmentParagraphs } from 'src/clauses/segment-paragraphs.util';
import { type Segmentation } from 'src/types/segmentation';

/** Cuts a PDF into clauses: its text layer, rebuilt into paragraphs, through `segmentParagraphs`. */
export const segmentPdf = async (
  bytes: Uint8Array | Buffer,
): Promise<Segmentation> => segmentParagraphs(await readPdfParagraphs(bytes));
