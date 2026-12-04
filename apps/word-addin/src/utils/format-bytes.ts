const UNITS = ['B', 'KB', 'MB', 'GB'];

export const formatBytes = (sizeBytes: number | null | undefined): string => {
  if (sizeBytes === null || sizeBytes === undefined || sizeBytes < 0) return '–';
  let value = sizeBytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) { value /= 1024; unit += 1; }
  return `${unit === 0 ? value : value.toFixed(1)} ${UNITS[unit]}`;
};
