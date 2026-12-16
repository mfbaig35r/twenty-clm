/** One paragraph of a document's body, with the little structure its format carries. */
export type DocumentParagraph = {
  text: string;
  style: string | null;
  numberingLevel: number | null;
  bold: boolean;
};
