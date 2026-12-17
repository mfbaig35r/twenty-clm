/** Where reading one migrated file left it: the values of Migration Item `readStatus`, with the note beside it. */
export type ReadState = {
  readStatus: 'READ' | 'CLAUSES_ONLY' | 'NEEDS_OCR' | 'FAILED';
  readNote: string;
};
