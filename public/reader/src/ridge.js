// Weighted ridge regression on standardized features, ported from BLINK ridge_path.
// One eigendecomposition of Z^T Z serves every lambda. Intercept is the weighted
// mean of y and is not penalized. Y rows are [x, y] targets.
import { jacobiEigen } from "./linalg.js";

export function ridgePath(X, Y, lambdas, weights = null) {
  const n = X.length;
  const d = X[0].length;
  const sw = weights ?? new Array(n).fill(1);
  const tot = sw.reduce((p, q) => p + q, 0);
  const mu = new Array(d).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) mu[j] += (sw[i] * X[i][j]) / tot;
  const sd = new Array(d).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) sd[j] += (sw[i] * (X[i][j] - mu[j]) ** 2) / tot;
  for (let j = 0; j < d; j++) {
    sd[j] = Math.sqrt(sd[j]);
    if (sd[j] < 1e-9) sd[j] = 1;
  }
  const ybar = [0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) ybar[k] += (sw[i] * Y[i][k]) / tot;

  const G = Array.from({ length: d }, () => new Array(d).fill(0));
  const b = Array.from({ length: d }, () => [0, 0]);
  const z = new Array(d);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(sw[i]);
    for (let j = 0; j < d; j++) z[j] = ((X[i][j] - mu[j]) / sd[j]) * r;
    for (let j = 0; j < d; j++) {
      for (let k = j; k < d; k++) G[j][k] += z[j] * z[k];
      for (let c = 0; c < 2; c++) b[j][c] += z[j] * (Y[i][c] - ybar[c]) * r;
    }
  }
  for (let j = 0; j < d; j++) for (let k = 0; k < j; k++) G[j][k] = G[k][j];
  const { values, vectors } = jacobiEigen(G);
  // Vt b, once.
  const vtb = Array.from({ length: d }, (_, k) => {
    const out = [0, 0];
    for (let j = 0; j < d; j++) for (let c = 0; c < 2; c++) out[c] += vectors[j][k] * b[j][c];
    return out;
  });
  return lambdas.map((lambda) => {
    const coef = Array.from({ length: d }, () => [0, 0]);
    for (let k = 0; k < d; k++) {
      const e = Math.max(values[k], 0);
      const s = 1 / (e + lambda);
      for (let j = 0; j < d; j++) for (let c = 0; c < 2; c++) coef[j][c] += vectors[j][k] * s * vtb[k][c];
    }
    return { lambda, mu: mu.slice(), sd: sd.slice(), bias: ybar.slice(), coef };
  });
}

// coef is d x 2 on the standardized scale.
export function predict(model, x) {
  const out = [model.bias[0], model.bias[1]];
  for (let j = 0; j < x.length; j++) {
    const z = (x[j] - model.mu[j]) / model.sd[j];
    out[0] += z * model.coef[j][0];
    out[1] += z * model.coef[j][1];
  }
  return out;
}
