const UNSAFE = /[^A-Za-z0-9._-]+/g;
const EDGE_DOTS_OR_UNDERSCORES = /^[._]+|[._]+$/g;
const DOT_RUNS = /\.{2,}/g;

/** contracts/<contractId>/<unique>/<file name> — unique segment keeps re-uploads of the same name apart. */
export const buildStorageKey = (contractId: string, fileName: string, unique: string): string => {
  const safeName =
    fileName.replace(UNSAFE, '_').replace(DOT_RUNS, '.').replace(/_+/g, '_').replace(EDGE_DOTS_OR_UNDERSCORES, '') || 'document';

  return `contracts/${contractId}/${unique}/${safeName}`;
};
