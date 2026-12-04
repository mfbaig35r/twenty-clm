export type DocumentVersionSummary = {
  id: string;
  name: string;
  versionNumber: number | null;
  fileName: string;
  fileType: string;
  sizeBytes: number | null;
  sha256: string;
  source: string | null;
  authoringSurface: string | null;
  note: string;
  isLocked: boolean;
  createdAt: string;
};
