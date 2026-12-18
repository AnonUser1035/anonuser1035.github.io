// Calibration schedule logic. Pure: no DOM, no timers.
import { MIN_USABLE } from "./filter.js";

export const DEFAULTS = {
  grid: 3,
  inset: 0.1, // 10, 50, 90 percent for a 3 x 3 grid
  dot_ms: 1500,
  min_usable: MIN_USABLE,
  min_points: 7,
};

// 32-bit FNV-1a of a string.
export function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(items, seed) {
  const rnd = mulberry32(seed);
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// size x size grid in raster order. Positions are CSS px in the viewport.
export function gridPoints(width, height, size = DEFAULTS.grid, inset = DEFAULTS.inset) {
  const out = [];
  const frac = (i) => (size === 1 ? 0.5 : inset + ((1 - 2 * inset) * i) / (size - 1));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const fx = frac(i);
      const fy = frac(j);
      out.push({ point: out.length, fx, fy, x: fx * width, y: fy * height });
    }
  }
  return out;
}

export function orderSeed(sessionId, attempt) {
  return hashSeed(`${sessionId}:${attempt}`);
}

export function shuffledGrid(width, height, sessionId, attempt, size, inset) {
  return shuffled(gridPoints(width, height, size, inset), orderSeed(sessionId, attempt));
}

// results: [{ point, usable: n }] from the first pass. Points to show again once.
export function pointsToRepeat(results, minUsable = DEFAULTS.min_usable) {
  return results.filter((r) => r.usable < minUsable).map((r) => r.point);
}

// All dot results (first pass and repeats). For each point keep the attempt with
// the most usable frames. Points under minUsable are excluded and reported.
export function chooseBest(results, minUsable = DEFAULTS.min_usable) {
  const best = new Map();
  for (const r of results) {
    const cur = best.get(r.point);
    if (!cur || r.usable > cur.usable) best.set(r.point, r);
  }
  const included = [];
  const excluded = [];
  for (const r of best.values()) (r.usable >= minUsable ? included : excluded).push(r);
  included.sort((a, b) => a.point - b.point);
  excluded.sort((a, b) => a.point - b.point);
  return { included, excluded };
}

export function enoughPoints(included, minPoints = DEFAULTS.min_points) {
  return included.length >= minPoints;
}
