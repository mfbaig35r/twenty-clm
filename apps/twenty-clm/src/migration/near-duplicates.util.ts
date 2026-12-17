import { type NearDuplicateGroup } from 'src/types/near-duplicate-group';

const SHINGLE = 5;
const HASHES = 64;
const BANDS = 16;
const ROWS = HASHES / BANDS;

// FNV-1a, 32-bit: a fast, stable hash for word shingles.
const fnv = (s: string, seed = 0x811c9dc5): number => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

/** The text's five-word shingles, case and punctuation aside, as 32-bit hashes. */
const shingles = (text: string): Set<number> => {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<number>();
  for (let i = 0; i + SHINGLE <= words.length; i += 1)
    out.add(fnv(words.slice(i, i + SHINGLE).join(' ')));
  return out;
};

const jaccard = (a: Set<number>, b: Set<number>): number => {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const x of small) if (large.has(x)) shared += 1;
  return shared / (a.size + b.size - shared);
};

const SEEDS = Array.from({ length: HASHES }, (_, i) => fnv(`seed-${i}`));

const minhash = (set: Set<number>): number[] =>
  SEEDS.map((seed) => {
    let min = 0xffffffff;
    for (const x of set) {
      const h = Math.imul(x ^ seed, 0x5bd1e995) >>> 0;
      if (h < min) min = h;
    }
    return min;
  });

/**
 * Groups documents whose text is nearly the same (a draft and its signed copy, a Word file and its PDF): five-word
 * shingles compared by Jaccard similarity, with MinHash banding to find the pairs worth comparing, so a large run
 * is not compared every document against every other. Documents too short to judge (under 50 words) are left out.
 * Pairs at or above `threshold` are joined into groups; nothing here decides which copy to keep.
 */
export const nearDuplicateGroups = (
  docs: readonly { id: string; text: string }[],
  threshold = 0.8,
): NearDuplicateGroup[] => {
  const sets = new Map<string, Set<number>>();
  for (const d of docs) {
    const s = shingles(d.text);
    if (s.size >= 46) sets.set(d.id, s);
  }
  const buckets = new Map<string, string[]>();
  for (const [id, set] of sets) {
    const sig = minhash(set);
    for (let b = 0; b < BANDS; b += 1) {
      const key = `${b}:${sig.slice(b * ROWS, (b + 1) * ROWS).join(',')}`;
      buckets.set(key, [...(buckets.get(key) ?? []), id]);
    }
  }
  const compared = new Set<string>();
  const pairs: NearDuplicateGroup['pairs'] = [];
  for (const ids of buckets.values()) {
    for (let i = 0; i < ids.length; i += 1)
      for (let j = i + 1; j < ids.length; j += 1) {
        const [a, b] = [ids[i], ids[j]].sort() as [string, string];
        const key = `${a}|${b}`;
        if (compared.has(key)) continue;
        compared.add(key);
        const similarity = jaccard(
          sets.get(a) as Set<number>,
          sets.get(b) as Set<number>,
        );
        if (similarity >= threshold)
          pairs.push({
            a,
            b,
            similarity: Math.round(similarity * 1000) / 1000,
          });
      }
  }
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  for (const { a, b } of pairs) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  const groups = new Map<string, NearDuplicateGroup>();
  for (const pair of pairs) {
    const root = find(pair.a);
    const group = groups.get(root) ?? { ids: [], pairs: [] };
    for (const id of [pair.a, pair.b])
      if (!group.ids.includes(id)) group.ids.push(id);
    group.pairs.push(pair);
    groups.set(root, group);
  }
  return [...groups.values()];
};
