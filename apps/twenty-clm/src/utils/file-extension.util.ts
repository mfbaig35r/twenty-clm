/** "Acme MSA.DOCX" → "docx"; no extension → "". */
export const fileExtension = (fileName: string): string => {
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName);
  return match ? match[1].toLowerCase() : '';
};
