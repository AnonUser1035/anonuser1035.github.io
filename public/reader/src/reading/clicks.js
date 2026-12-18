// Click lookups. Pure: no DOM.
export const MAX_SAMPLE_GAP_MS = 150;

// boxes: [{ index, left, top, right, bottom }]. Left and top edges count, right and bottom do not.
// No tolerance: a click outside every box has no word.
export function lookupWord(point, boxes) {
  const [x, y] = point;
  for (const b of boxes) if (x >= b.left && x < b.right && y >= b.top && y < b.bottom) return b.index;
  return null;
}

// samples: sorted by t_ms. Returns { index, dt_ms, sample } or null when none is within maxGapMs.
export function nearestSample(samples, t, maxGapMs = MAX_SAMPLE_GAP_MS) {
  if (!samples.length) return null;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t_ms < t) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  if (lo > 0 && Math.abs(samples[lo - 1].t_ms - t) <= Math.abs(samples[lo].t_ms - t)) best = lo - 1;
  const dt = samples[best].t_ms - t;
  if (Math.abs(dt) > maxGapMs) return null;
  return { index: best, dt_ms: dt, sample: samples[best] };
}

// Click record as exported. raw: { t_ms, x, y, kind, drift, page_index, word_index, layout_id }.
export function resolveClick(raw, samples) {
  const near = nearestSample(samples, raw.t_ms);
  return {
    ...raw,
    sample_index: near ? near.index : null,
    sample_dt_ms: near ? Math.round(near.dt_ms * 1000) / 1000 : null,
    face: near ? near.sample.face : null,
    pred: near ? near.sample.pred : null,
    features: near ? near.sample.features : null,
  };
}
