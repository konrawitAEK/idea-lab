// Seeded PRNG so every run is reproducible: same seed + scenario => same result.
// mulberry32 — fast, good enough for simulation (not crypto).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn an arbitrary string (e.g. "2701" or a scenario id) into a 32-bit seed. */
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small helpers bound to a rng function. */
export function makeRandom(rng) {
  return {
    next: rng,
    float: (min, max) => min + rng() * (max - min),
    int: (min, max) => Math.floor(min + rng() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(rng() * arr.length)],
    sample(arr, count) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, count);
    },
    // Weighted pick: items = [{weight, ...}], returns one item.
    weighted(items) {
      const total = items.reduce((s, it) => s + (it.weight ?? it.share ?? 1), 0);
      let r = rng() * total;
      for (const it of items) {
        r -= it.weight ?? it.share ?? 1;
        if (r <= 0) return it;
      }
      return items[items.length - 1];
    },
  };
}
