export type Settings = { baseUrl: string; apiKey: string };

export type ContractSummary = { id: string; name: string; status: string; contractType: string };

export type VersionSummary = {
  id: string;
  name: string;
  versionNumber: number | null;
  fileName: string;
  fileType: string;
  sizeBytes: number | null;
  sha256: string;
  source: string | null;
  authoringSurface: string | null;
  createdAt: string;
};
