/** A run's created files by reading state. */
export type ReadCounts = {
  pending: number;
  read: number;
  clausesOnly: number;
  needsOcr: number;
  failed: number;
};
