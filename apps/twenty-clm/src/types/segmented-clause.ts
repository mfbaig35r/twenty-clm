import { type ClauseType } from 'src/clauses/clause-types';

export type SegmentedClause = {
  ordinal: number;
  level: number;
  clausePath: string;
  number: string | null;
  heading: string | null;
  text: string;
  charStart: number;
  charEnd: number;
  sha256: string;
  clauseType: ClauseType;
};
