/** What an editor session token carries: which version opens, for which contract, under which file name. */
export type EditorSession = {
  documentVersionId: string;
  contractId: string;
  fileName: string;
  userName: string;
};
