/** Label identifier for a Document Version record, e.g. "v3 · Acme MSA.docx". */
export const versionLabel = (versionNumber: number, fileName: string): string =>
  `v${versionNumber} · ${fileName}`;
