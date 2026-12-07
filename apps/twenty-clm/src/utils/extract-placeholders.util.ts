import PizZip from 'pizzip';

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_.]*)\}/g;

/**
 * Placeholders a .docx template references, as {name}. Word often splits a word across runs,
 * so tags are stripped first and the text of each paragraph joined before matching.
 */
export const extractPlaceholders = (docx: Uint8Array | Buffer): string[] => {
  const zip = new PizZip(docx);
  const parts = Object.keys(zip.files).filter((name) =>
    /^word\/(document|header\d*|footer\d*)\.xml$/.test(name),
  );
  const found = new Set<string>();
  for (const part of parts) {
    const xml = zip.file(part)?.asText() ?? '';
    const text = xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
    for (const match of text.matchAll(PLACEHOLDER)) found.add(match[1]);
  }
  return [...found].sort();
};
