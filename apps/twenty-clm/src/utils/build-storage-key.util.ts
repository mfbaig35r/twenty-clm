const UNSAFE = /[^A-Za-z0-9._-]+/g;
const EDGE_DOTS_OR_UNDERSCORES = /^[._]+|[._]+$/g;
const DOT_RUNS = /\.{2,}/g;

/** contracts/<contractId>/<unique>/<file name>: the unique segment keeps re-uploads of the same name apart. */
export const buildStorageKey = (
  contractId: string,
  fileName: string,
  unique: string,
): string => {
  const safeName =
    fileName
      .replace(UNSAFE, '_')
      .replace(DOT_RUNS, '.')
      .replace(/_+/g, '_')
      .replace(EDGE_DOTS_OR_UNDERSCORES, '') || 'document';

  return `contracts/${contractId}/${unique}/${safeName}`;
};

/**
 * A key a caller hands back (after a presigned upload) must sit under the record it is being attached to:
 * contracts/<contractId>/… for a version, templates/<templateId>/… for a template file. Without this, anyone who
 * may edit one record could attach, and then download, another record's file.
 */
export const storageKeyBelongsTo = (
  storageKey: string,
  folder: 'contracts' | 'templates',
  recordId: string,
): boolean => {
  if (!/^[0-9a-f-]{36}$/i.test(recordId)) return false;
  const prefix = `${folder}/${recordId}/`;
  return (
    storageKey.startsWith(prefix) &&
    !storageKey.slice(prefix.length).includes('..') &&
    storageKey.length > prefix.length
  );
};
