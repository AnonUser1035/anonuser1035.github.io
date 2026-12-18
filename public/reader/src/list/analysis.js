// Dwell analysis of a list-mode session file (schema_version 3). Pure: no DOM, no network.
// Port of the coordinator's Python analysis:
//   per-frame prediction from the fit actually used, blink and face filter,
//   a session affine map fitted on guided-pass frames (target = highlighted item center),
//   a per-page median shift on the free pass, nearest-item assignment within 180 px,
//   guided-pass accuracy with its own per-page shift on the guided frames,
//   dwell = assigned frames x 33.3 ms, then per-condition mean, SD, SE and 95% t interval.
//   Several sessions are scaled to a common session mean before pooling (poolSessions).
import { predict } from "../ridge.js";

export const FRAME_MS = 33.3; // nominal frame period, kept fixed for parity with the Python analysis
export const ASSIGN_PX = 180; // a frame farther than this from every item on its page is not assigned
export const GUIDED_LAG_MS = 50; // guided window is [onset + 50, offset + 50) ms
export const BLINK_MAX = 0.35;
export const MIN_GUIDED_FRAMES = 30;
export const CONDITIONS = ["word", "pseudo_similar", "pseudo_dissimilar", "scrambled"];
export const CONDITION_LABELS = { word: "Words", pseudo_similar: "Similar swap", pseudo_dissimilar: "Dissimilar swap", scrambled: "Scrambled" };

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs) {
  const s = xs.slice().sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const median2 = (pts) => [median(pts.map((p) => p[0])), median(pts.map((p) => p[1]))];
const mean2 = (pts) => [mean(pts.map((p) => p[0])), mean(pts.map((p) => p[1]))];

// ---- t distribution ----

function logGamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (const ci of c) ser += ci / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a, b, x) {
  const FPMIN = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

// Regularized incomplete beta I_x(a, b).
function incBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

// Student t CDF with df degrees of freedom.
export function tCdf(t, df) {
  const p = 0.5 * incBeta(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? 1 - p : p;
}

// Quantile of Student t (p in (0, 1)), by bisection on the CDF. Accurate far beyond 0.01.
export function tQuantile(p, df) {
  if (!(df > 0) || !(p > 0 && p < 1)) return NaN;
  if (p === 0.5) return 0;
  if (p < 0.5) return -tQuantile(1 - p, df);
  let lo = 0;
  let hi = 1;
  while (tCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// n, mean, SD (n - 1), SE = SD / sqrt(n), 95% CI = mean +/- t(0.975, n - 1) SE.
export function summarize(values) {
  const v = values.filter(Number.isFinite);
  const n = v.length;
  const m = mean(v);
  const sd = n > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)) : NaN;
  const se = n > 1 ? sd / Math.sqrt(n) : NaN;
  const t = n > 1 ? tQuantile(0.975, n - 1) : NaN;
  const half = t * se;
  return { n, mean: m, sd, se, t, ci_half: half, ci_lo: m - half, ci_hi: m + half };
}

export function summarizeByCondition(items, key = "dwell_ms") {
  const out = {};
  for (const c of CONDITIONS) out[c] = summarize(items.filter((it) => it.condition === c).map((it) => it[key]));
  return out;
}

// ---- geometry ----

// Least squares affine map from [px, py, 1] to [tx, ty]: returns a 3 x 2 matrix A (rows: x, y, 1).
export function fitAffine(P, T) {
  const G = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const B = [[0, 0], [0, 0], [0, 0]];
  for (let i = 0; i < P.length; i++) {
    const r = [P[i][0], P[i][1], 1];
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) G[j][k] += r[j] * r[k];
      B[j][0] += r[j] * T[i][0];
      B[j][1] += r[j] * T[i][1];
    }
  }
  return solve3(G, B);
}

// Gauss-Jordan with partial pivoting on a 3 x 3 system with two right-hand sides.
function solve3(G, B) {
  const M = G.map((row, i) => [...row, ...B[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error("affine fit is singular (gaze did not move)");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => [row[3] / row[i], row[4] / row[i]]);
}

export const applyAffine = (A, p) => [p[0] * A[0][0] + p[1] * A[1][0] + A[2][0], p[0] * A[0][1] + p[1] * A[1][1] + A[2][1]];

function nearest(q, centers) {
  let best = -1;
  let bd = Infinity;
  for (let k = 0; k < centers.length; k++) {
    const d = Math.hypot(q[0] - centers[k][0], q[1] - centers[k][1]);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return { k: best, d: bd };
}

// ---- one session ----

// Gaze frames usable for the analysis: face found, the fit's features present, no blink. Adds pred.
export function usableGaze(samples, fit, blinkMax = BLINK_MAX) {
  const out = [];
  for (const s of samples) {
    const f = s.features;
    if (!s.face || !f) continue;
    if (f.blink_l > blinkMax || f.blink_r > blinkMax) continue;
    const x = fit.names.map((n) => f[n]);
    if (!x.every(Number.isFinite)) continue;
    const pred = predict(fit, x);
    if (!pred.every(Number.isFinite)) continue;
    out.push({ t: s.t_ms, pred });
  }
  return out;
}

// Item centers per page in a pass, from the page's first layout: Map page_index -> [{ item_index, center }].
function pageCenters(exp, pass) {
  const P = exp.list.passes.find((p) => p.pass === pass);
  const m = new Map();
  for (const pg of P?.pages ?? []) {
    const l = pg.layouts?.[0];
    if (l) m.set(pg.page_index, l.items.map((it) => ({ item_index: it.item_index, center: it.center })));
  }
  return m;
}

const inWindow = (frames, a, b) => frames.filter((f) => f.t >= a && f.t < b);

// exp: a parsed reader-list session file. Returns per-item dwell, per-page shifts, guided accuracy and a summary.
export function analyzeSession(exp, opts = {}) {
  if (!exp || !exp.list || !exp.metadata?.list) throw new Error("not a list-mode session file");
  const meta = exp.metadata.list;
  const fit = exp.fits.find((f) => f.attempt === meta.attempt_used) ?? exp.fits[exp.fits.length - 1];
  if (!fit || !fit.names || !fit.coef) throw new Error("the file has no calibration fit");
  const sb = exp.metadata.settings?.blink_max;
  const blinkMax = opts.blinkMax ?? (Number.isFinite(sb) ? sb : BLINK_MAX);
  const frameMs = opts.frameMs ?? FRAME_MS;
  const assignPx = opts.assignPx ?? ASSIGN_PX;
  const lag = opts.lagMs ?? GUIDED_LAG_MS;
  const gaze = usableGaze(exp.samples, fit, blinkMax);
  const items = exp.list.items;
  const gCenters = pageCenters(exp, "guided");
  const fCenters = pageCenters(exp, "free");

  // Guided frames with their targets.
  const guided = []; // { item_index, page_index, pred, target }
  for (const g of exp.list.guided_truth ?? []) {
    if (g.actual_onset == null || g.actual_offset == null) continue;
    const c = gCenters.get(g.page_index)?.find((x) => x.item_index === g.item_index)?.center;
    if (!c) continue;
    for (const f of inWindow(gaze, g.actual_onset + lag, g.actual_offset + lag)) guided.push({ item_index: g.item_index, page_index: g.page_index, pred: f.pred, target: c });
  }
  const minGuided = opts.minGuidedFrames ?? MIN_GUIDED_FRAMES;
  if (guided.length < minGuided) throw new Error(`only ${guided.length} usable guided-pass frames (at least ${minGuided} are needed); was the guided pass run?`);
  const A = fitAffine(guided.map((g) => g.pred), guided.map((g) => g.target));

  // Free pass: per page shift, then nearest-item assignment.
  const frames = new Map(items.map((_, i) => [i, 0]));
  const pages = [];
  const shifts = new Map();
  for (const fp of exp.list.free_pages ?? []) {
    const centers = fCenters.get(fp.page_index);
    if (!centers?.length || fp.onset_ms == null || fp.offset_ms == null) continue;
    const Q = inWindow(gaze, fp.onset_ms, fp.offset_ms).map((f) => applyAffine(A, f.pred));
    if (!Q.length) {
      pages.push({ page_index: fp.page_index, n_frames: 0, n_assigned: 0, shift: null });
      continue;
    }
    const mq = median2(Q);
    const mc = mean2(centers.map((c) => c.center));
    const shift = [mq[0] - mc[0], mq[1] - mc[1]];
    shifts.set(fp.page_index, shift);
    let assigned = 0;
    for (const q of Q) {
      const p = [q[0] - shift[0], q[1] - shift[1]];
      const { k, d } = nearest(p, centers.map((c) => c.center));
      if (k >= 0 && d < assignPx) {
        frames.set(centers[k].item_index, frames.get(centers[k].item_index) + 1);
        assigned++;
      }
    }
    pages.push({ page_index: fp.page_index, n_frames: Q.length, n_assigned: assigned, shift });
  }
  const freeItems = new Set([...fCenters.values()].flat().map((c) => c.item_index));
  const outItems = items
    .map((it, i) => ({ item_index: i, item_id: it.item_id, condition: it.condition, text: it.text, frames: frames.get(i), dwell_ms: frames.get(i) * frameMs }))
    .filter((it) => freeItems.has(it.item_index));

  const acc = guidedAccuracy(guided, A, gCenters, true);
  const accRaw = guidedAccuracy(guided, A, gCenters, false);
  const nGuidedItems = (exp.list.guided_truth ?? []).length;
  const perPage = [...gCenters.values()].map((c) => c.length);
  const chance = perPage.length ? mean(perPage.map((n) => 1 / n)) : NaN;

  return {
    list_id: meta.list_id,
    session_id: exp.metadata.session_id,
    attempt_used: fit.attempt,
    blink_max: blinkMax,
    frame_ms: frameMs,
    n_usable_frames: gaze.length,
    n_guided_frames: guided.length,
    affine: A,
    pages,
    items: outItems,
    guided_accuracy: { ...acc, n_items: nGuidedItems, chance_pct: 100 * chance, without_shift: accRaw },
    by_condition: summarizeByCondition(outItems),
  };
}

// Guided-pass accuracy. Guided frames through the session map; with `shift`, per guided page the median of
// that page's mapped guided frames is moved onto the mean of its guided-layout item centers. An item is correct
// when the median of its own frames is nearest its own center among the page's items.
export function guidedAccuracy(guided, A, gCenters, shift = true) {
  let correct = 0;
  let scored = 0;
  for (const [page, centers] of gCenters) {
    const onPage = guided.filter((g) => g.page_index === page).map((g) => ({ item_index: g.item_index, q: applyAffine(A, g.pred) }));
    if (!onPage.length) continue;
    let d = [0, 0];
    if (shift) {
      const mq = median2(onPage.map((f) => f.q));
      const mc = mean2(centers.map((c) => c.center));
      d = [mq[0] - mc[0], mq[1] - mc[1]];
    }
    const pts = centers.map((c) => c.center);
    for (const c of centers) {
      const own = onPage.filter((f) => f.item_index === c.item_index).map((f) => [f.q[0] - d[0], f.q[1] - d[1]]);
      if (!own.length) continue;
      scored++;
      if (centers[nearest(median2(own), pts).k].item_index === c.item_index) correct++;
    }
  }
  return { correct, scored, pct: scored ? (100 * correct) / scored : NaN };
}

// ---- several sessions ----

// Session adjustment by ratio: dwell x grand mean (all items of all sessions) / session mean (all items
// of that session), so every session has the same mean and no dwell turns negative. With one session nothing changes. Returns { sessions, items, by_condition, adjusted }.
export function poolSessions(analyses) {
  const all = analyses.flatMap((a) => a.items.map((it) => ({ ...it, list_id: a.list_id, session_id: a.session_id })));
  const adjusted = analyses.length > 1;
  const grand = mean(all.map((it) => it.dwell_ms));
  const sessMean = new Map(analyses.map((a) => [a.session_id, mean(a.items.map((it) => it.dwell_ms))]));
  const items = all.map((it) => ({ ...it, dwell_adj_ms: adjusted ? (it.dwell_ms * grand) / sessMean.get(it.session_id) : it.dwell_ms }));
  return {
    adjusted,
    grand_mean_ms: grand,
    sessions: analyses.map((a) => ({ list_id: a.list_id, session_id: a.session_id, mean_ms: sessMean.get(a.session_id), guided_accuracy: a.guided_accuracy, by_condition: a.by_condition })),
    items,
    by_condition: summarizeByCondition(items, "dwell_adj_ms"),
  };
}

// Per-item CSV of a pooled result.
export function dwellCsv(pooled) {
  const head = "list_id,session_id,item_index,item_id,condition,text,frames,dwell_ms,dwell_adj_ms";
  const q = (s) => (s == null ? "" : /[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s));
  const r1 = (v) => (Number.isFinite(v) ? String(Math.round(v * 10) / 10) : "");
  return [head, ...pooled.items.map((it) => [it.list_id, it.session_id, it.item_index, it.item_id, it.condition, it.text, it.frames, r1(it.dwell_ms), r1(it.dwell_adj_ms)].map(q).join(","))].join("\n") + "\n";
}
