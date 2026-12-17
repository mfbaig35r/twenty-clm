/** A proposed parent for a document that amends or works under another agreement. */
export type ParentProposal = {
  childId: string;
  /** Null when the agreement the child names was not found among the documents. */
  parentId: string | null;
  reference: { title: string; date: string | null };
  /** 'title and date' when both were found in the parent's opening; 'title only' is weaker and never sole-picked. */
  match: 'title and date' | 'title only' | 'not found' | 'ambiguous';
  candidates: string[];
};
