// Frame filtering for a dot: onset drop plus BLINK's steady_indices.
import { median } from "./linalg.js";

export const ONSET_DROP_MS = 300;
export const BLINK_MAX = 0.35;
export const STEADY_FLOOR = 0.004;
export const MIN_RUN = 3;
export const MIN_USABLE = 10;

// Last run of at least minLen steady, blink-free frames. Returns indices or [].
// face: bool[], blink: number[] (NaN counts as blinking), ix, iy: iris position.
export function steadyIndices(face, blink, ix, iy, minLen = MIN_RUN, blinkMax = BLINK_MAX, floor = STEADY_FLOOR) {
  const n = face.length;
  if (n === 0) return [];
  const ok = face.map((f, i) => f && (Number.isNaN(blink[i]) ? 1 : blink[i]) < blinkMax);
  if (!ok.some(Boolean)) return [];
  const v = new Array(n);
  v[0] = Infinity;
  for (let i = 1; i < n; i++) v[i] = Math.hypot(ix[i] - ix[i - 1], iy[i] - iy[i - 1]);
  const finite = v.filter(Number.isFinite);
  const thr = finite.length ? Math.max(3 * median(finite), floor) : floor;
  const steady = ok.map((o, i) => o && v[i] <= thr);
  steady[0] = ok[0];
  let best = null;
  let start = null;
  for (let i = 0; i <= n; i++) {
    const st = i < n && steady[i];
    if (st && start === null) start = i;
    else if (!st && start !== null) {
      if (i - start >= minLen) best = [start, i];
      start = null;
    }
  }
  if (!best) return [];
  const out = [];
  for (let i = best[0]; i < best[1]; i++) out.push(i);
  return out;
}

// samples: gaze-sample records of one dot in time order. onsetMs is the dot onset.
// Returns the usable samples (onset drop, then steady frames).
export function usableFrames(samples, onsetMs, dropMs = ONSET_DROP_MS) {
  const win = samples.filter((s) => s.t_ms >= onsetMs + dropMs);
  const face = win.map((s) => !!s.face && !!s.features);
  const blink = win.map((s) => (s.features ? Math.max(s.features.blink_r, s.features.blink_l) : NaN));
  const ix = win.map((s) => (s.features ? (s.features.iris_x_l + s.features.iris_x_r) / 2 : NaN));
  const iy = win.map((s) => (s.features ? (s.features.iris_y_l + s.features.iris_y_r) / 2 : NaN));
  return steadyIndices(face, blink, ix, iy).map((i) => win[i]);
}
