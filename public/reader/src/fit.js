// Model fit with leave-one-point-out (LOPO) choice of feature set and lambda.
import { ridgePath, predict } from "./ridge.js";
import { FEATURE_SETS, featureVector } from "./features.js";
import { mean } from "./linalg.js";

export const LAMBDAS = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10];
export const SETS = ["basic", "poly"];
const TIE = 1e-9;

// points: [{ point, target: [x, y], frames: [features object, ...] }]
function stack(points, setName) {
  const X = [];
  const Y = [];
  const W = [];
  for (const p of points) {
    for (const f of p.frames) {
      X.push(featureVector(f, setName));
      Y.push(p.target);
      W.push(1 / p.frames.length); // every point sums to 1
    }
  }
  return { X, Y, W };
}

export function meanPrediction(model, setName, frames) {
  let sx = 0;
  let sy = 0;
  for (const f of frames) {
    const [x, y] = predict(model, featureVector(f, setName));
    sx += x;
    sy += y;
  }
  return [sx / frames.length, sy / frames.length];
}

// Returns null when there are not enough points.
export function fitModel(points, { sets = SETS, lambdas = LAMBDAS, minPoints = 7 } = {}) {
  if (points.length < minPoints) return null;
  const cv = {}; // cv[set][lambdaIndex][pointIndex] = error px
  for (const s of sets) {
    cv[s] = lambdas.map(() => new Array(points.length));
    points.forEach((held, pi) => {
      const train = stack(points.filter((_, i) => i !== pi), s);
      const path = ridgePath(train.X, train.Y, lambdas, train.W);
      path.forEach((model, li) => {
        const [mx, my] = meanPrediction(model, s, held.frames);
        cv[s][li][pi] = Math.hypot(mx - held.target[0], my - held.target[1]);
      });
    });
  }
  // Smaller set first, then larger lambda wins ties.
  let best = null;
  const table = [];
  for (const s of sets) {
    for (let li = lambdas.length - 1; li >= 0; li--) {
      const score = mean(cv[s][li]);
      table.push({ feature_set: s, lambda: lambdas[li], cv_mean_px: score });
      if (!best || score < best.score - TIE) best = { s, li, score };
    }
  }
  const all = stack(points, best.s);
  const model = ridgePath(all.X, all.Y, [lambdas[best.li]], all.W)[0];
  return {
    feature_set: best.s,
    names: FEATURE_SETS[best.s],
    lambda: model.lambda,
    mu: model.mu,
    sd: model.sd,
    bias: model.bias,
    coef: model.coef,
    cv_mean_px: best.score,
    cv_errors_px: cv[best.s][best.li].map((e, i) => ({ point: points[i].point, error_px: e })),
    cv_table: table,
    n_points: points.length,
    n_frames: all.X.length,
  };
}

// Raw model output for one frame's features object.
export function predictFrame(fit, features) {
  return predict(fit, fit.names.map((n) => features[n]));
}
