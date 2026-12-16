import { type SegmentedClause } from 'src/types/segmented-clause';

export type Segmentation = {
  clauses: SegmentedClause[];
  /** The body paragraphs joined with newlines; clause offsets index into this. */
  plainText: string;
  /** Words accounted for by the clauses divided by words in the text. 1 when nothing was dropped. */
  coverage: number;
  /** True when no structure was found and the document was cut into blocks instead. */
  fallback: boolean;
};
