/** One stored clause of a version, with the generated client's nullable fields given their defaults once. */
export type ClauseRow = {
  id: string;
  ordinal: number;
  level: number;
  clausePath: string;
  number: string | null;
  heading: string | null;
  text: string;
  sha256: string;
  clauseType: string;
  typeSource: string;
  subject: string | null;
  summary: string | null;
};
