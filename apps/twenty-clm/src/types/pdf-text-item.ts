/** A run of text on a PDF page at its position: x and y of its baseline in points, y counting up from the bottom. */
export type PdfTextItem = {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
