/** Documents whose text is nearly the same, with the similarity of each linked pair. */
export type NearDuplicateGroup = {
  ids: string[];
  pairs: { a: string; b: string; similarity: number }[];
};
