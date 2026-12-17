/** Which copy in a group reads as the executed one, and why each copy scored as it did. */
export type ExecutedPick = {
  /** Null when no copy reads as signed, or two read as signed equally: a person decides. */
  executedId: string | null;
  signals: { id: string; score: number; reasons: string[] }[];
};
