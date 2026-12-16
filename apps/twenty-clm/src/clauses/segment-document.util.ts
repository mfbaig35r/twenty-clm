import { segmentDocx } from 'src/clauses/segment-docx.util';
import { segmentPdf } from 'src/clauses/segment-pdf.util';
import { type Segmentation } from 'src/types/segmentation';

/** Cuts a stored document into clauses with the reader for its kind (see `segmentableFile`). */
export const segmentDocument = async (
  bytes: Uint8Array | Buffer,
  kind: 'docx' | 'pdf',
): Promise<Segmentation> =>
  kind === 'pdf' ? segmentPdf(bytes) : segmentDocx(bytes);
