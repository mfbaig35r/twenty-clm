/** Which stored files the clause layer can cut: Word documents and PDFs, by content type or extension. */
export const segmentableFile = (
  fileType: string | null | undefined,
  fileName: string | null | undefined,
): 'docx' | 'pdf' | null => {
  const type = fileType ?? '';
  const name = (fileName ?? '').toLowerCase();
  if (
    type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    name.endsWith('.docx')
  )
    return 'docx';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  return null;
};
