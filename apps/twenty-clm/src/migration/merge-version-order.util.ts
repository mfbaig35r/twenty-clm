/**
 * The version numbers of a merged contract: every version in creation order, except the executed copy, which comes
 * last so it is the contract's latest version. Names keep their file and take the new number ("v3 · MSA.pdf").
 */
export const mergeVersionOrder = (
  versions: readonly { id: string; createdAt: string; name: string | null }[],
  executedVersionId: string | null,
): { id: string; versionNumber: number; name: string }[] => {
  const ordered = [...versions].sort(
    (a, b) =>
      Number(a.id === executedVersionId) - Number(b.id === executedVersionId) ||
      a.createdAt.localeCompare(b.createdAt),
  );
  return ordered.map((v, i) => ({
    id: v.id,
    versionNumber: i + 1,
    name: `v${i + 1} · ${(v.name ?? '').replace(/^v\d+\s*·\s*/, '')}`,
  }));
};
