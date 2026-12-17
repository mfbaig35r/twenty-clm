// FNV-1a, then a small LCG: the same seed always gives the same order, on any machine.
const seedFrom = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

/**
 * A random sample that stays the same for the same seed and the same ids, whatever order they arrive in: the ids are
 * sorted, shuffled with a generator seeded from `seed`, and the first `size` kept. A review can then be reloaded or
 * continued by someone else and still be the same sample.
 */
export const seededSample = <T extends string>(
  ids: readonly T[],
  size: number,
  seed: string,
): T[] => {
  const pool = [...new Set(ids)].sort();
  let state = seedFrom(seed) || 1;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [pool[i], pool[j]] = [pool[j] as T, pool[i] as T];
  }
  return pool.slice(0, size);
};
