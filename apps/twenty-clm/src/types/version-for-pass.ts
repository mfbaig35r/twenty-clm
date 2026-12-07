/** The little a model pass needs to know about the version it works on. */
export type VersionForPass = {
  id: string;
  name: string | null;
  contractId: string;
  versionNumber: number | null;
  /** The contract's matter at write time; copied onto every row the pass writes so walls reach them. */
  matterId: string | null;
};
