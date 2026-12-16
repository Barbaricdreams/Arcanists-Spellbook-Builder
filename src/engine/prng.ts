export interface StatefulRng {
  next: () => number;
  getState: () => number;
  setState: (state: number) => void;
}

export function createStatefulRng(seed: number): StatefulRng {
  let t = seed >>> 0;
  return {
    next() {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    },
    getState() {
      return t >>> 0;
    },
    setState(state: number) {
      t = state >>> 0;
    },
  };
}

export function mulberry32(seed: number): () => number {
  const rng = createStatefulRng(seed);
  return () => rng.next();
}

export function randRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function randInt(rng: () => number, min: number, maxInclusive: number): number {
  return Math.floor(randRange(rng, min, maxInclusive + 1));
}
