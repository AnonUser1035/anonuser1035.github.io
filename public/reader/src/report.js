// Validation report: error in px and deg, bias vs scatter, flag, fps summary.
import { mean, median, percentile } from "./linalg.js";
import { pxToDeg, ASSUMED_DISTANCE_CM } from "./geometry.js";

export const STOP_DEG = 8;
export const Z_RANGE_CM = [30, 80];

function errStats(dists) {
  return { n: dists.length, mean_px: mean(dists), median_px: median(dists), p90_px: percentile(dists, 90) };
}

// frames: [{ point, pred: [x, y], target: [x, y], head_tz }] usable validation frames.
export function buildReport(frames, pxPerCm, fps = null) {
  const byPoint = new Map();
  for (const f of frames) {
    if (!byPoint.has(f.point)) byPoint.set(f.point, []);
    byPoint.get(f.point).push(f);
  }
  const err = (f) => [f.pred[0] - f.target[0], f.pred[1] - f.target[1]];
  const dist = (f) => Math.hypot(...err(f));

  const perPoint = [];
  for (const [point, fs] of [...byPoint.entries()].sort((a, b) => a[0] - b[0])) {
    const es = fs.map(err);
    const bx = mean(es.map((e) => e[0]));
    const by = mean(es.map((e) => e[1]));
    // Precision: RMS distance of predictions from their own mean.
    const precision = Math.sqrt(mean(es.map((e) => (e[0] - bx) ** 2 + (e[1] - by) ** 2)));
    perPoint.push({
      point,
      target: fs[0].target,
      ...errStats(fs.map(dist)),
      mean_abs_x_px: mean(es.map((e) => Math.abs(e[0]))),
      mean_abs_y_px: mean(es.map((e) => Math.abs(e[1]))),
      bias_px: [bx, by],
      precision_px: precision,
    });
  }

  const dists = frames.map(dist);
  const stats = errStats(dists);
  // Overall bias: mean of per-point bias vectors. Scatter: RMS of per-frame error
  // vectors after removing it, so it includes between-point systematic error.
  const bias = [mean(perPoint.map((p) => p.bias_px[0])), mean(perPoint.map((p) => p.bias_px[1]))];
  const scatter = Math.sqrt(mean(frames.map((f) => {
    const e = err(f);
    return (e[0] - bias[0]) ** 2 + (e[1] - bias[1]) ** 2;
  })));

  const medianZ = median(frames.map((f) => Math.abs(f.head_tz)));
  const zOk = Number.isFinite(medianZ) && medianZ >= Z_RANGE_CM[0] && medianZ <= Z_RANGE_CM[1];
  const flagDistance = zOk ? medianZ : ASSUMED_DISTANCE_CM;
  const deg = (px, d) => pxToDeg(px, pxPerCm, d);
  const degAt = (d) => ({
    mean_deg: deg(stats.mean_px, d),
    median_deg: deg(stats.median_px, d),
    p90_deg: deg(stats.p90_px, d),
    bias_deg: deg(Math.hypot(...bias), d),
    scatter_deg: deg(scatter, d),
  });
  const flagMedianDeg = deg(stats.median_px, flagDistance);

  return {
    n_frames: frames.length,
    ...stats,
    mean_abs_x_px: mean(frames.map((f) => Math.abs(err(f)[0]))),
    mean_abs_y_px: mean(frames.map((f) => Math.abs(err(f)[1]))),
    bias_px: bias,
    scatter_px: scatter,
    precision_px: Math.sqrt(mean(perPoint.map((p) => p.precision_px ** 2))),
    per_point: perPoint,
    median_head_z_cm: medianZ,
    deg_at_60cm: degAt(ASSUMED_DISTANCE_CM),
    deg_at_head_z: Number.isFinite(medianZ) ? degAt(medianZ) : null,
    flag: {
      too_inaccurate: flagMedianDeg > STOP_DEG,
      threshold_deg: STOP_DEG,
      median_deg: flagMedianDeg,
      distance_cm: flagDistance,
      used_60cm_fallback: !zOk,
    },
    fps,
  };
}

// Counts for the fps summary. Each entry of `ticks` is one readout:
// { proc_fps, cam_fps }. frameCounts are the presentedFrames of processed frames.
export function summarizeFps(ticks, frameCounts) {
  const proc = ticks.map((t) => t.proc_fps).filter(Number.isFinite);
  const cam = ticks.map((t) => t.cam_fps).filter(Number.isFinite);
  let dropped = 0;
  let span = 0;
  for (let i = 1; i < frameCounts.length; i++) {
    const d = frameCounts[i] - frameCounts[i - 1];
    if (d > 0) {
      span += d;
      dropped += d - 1;
    }
  }
  return {
    median_processing_fps: median(proc),
    median_camera_fps: median(cam),
    dropped_frame_share: span > 0 ? dropped / span : null,
  };
}
