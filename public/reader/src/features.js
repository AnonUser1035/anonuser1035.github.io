// Per-frame gaze features, ported from BLINK features.py and gaze_model.py.
// "right" and "left" are the participant's own eyes. Landmarks come from the
// unmirrored frame, in pixel space (normalized x, y times video width, height).

export const RIGHT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
export const LEFT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
export const RIGHT_IRIS = [468, 469, 470, 471, 472];
export const LEFT_IRIS = [473, 474, 475, 476, 477];
// 42 points, fixed order. Exported eye_lm uses this order.
export const EYE_REGION = [...RIGHT_EYE, ...LEFT_EYE, ...RIGHT_IRIS, ...LEFT_IRIS];

// (user-left side, user-right side) corner for each eye.
const RIGHT_EYE_CORNERS = [133, 33];
const LEFT_EYE_CORNERS = [263, 362];
const RIGHT_IRIS_CENTER = 468;
const LEFT_IRIS_CENTER = 473;
// p1 corner, p2 p3 upper lid, p4 corner, p5 p6 lower lid.
const RIGHT_EAR_POINTS = [33, 160, 158, 133, 153, 144];
const LEFT_EAR_POINTS = [362, 385, 387, 263, 373, 380];

// Blendshape names, taken at face value: eyeBlinkRight is the user's right eye.
// Verified live in task 3.4.
export const BLINK_R_NAME = "eyeBlinkRight";
export const BLINK_L_NAME = "eyeBlinkLeft";

export const BASIC = ["iris_x_l", "iris_x_r", "iris_y_l", "iris_y_r", "yaw", "pitch", "roll", "head_tx", "head_ty", "head_tz"];
export const POLY = [...BASIC, "ix2", "iy2", "ixiy", "ix_yaw", "iy_pitch"];
export const FEATURE_SETS = { basic: BASIC, poly: POLY };

export const MATRIX_LAYOUT = "column-major";

// The only reader of the head matrix. data is the flat 16 array.
// Column-major: element (row, col) is data[col * 4 + row].
export function matrixAt(data, row, col) {
  return data[col * 4 + row];
}

const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;

// (yaw, pitch, roll) in degrees from R = Ry(yaw) Rx(pitch) Rz(roll).
export function eulerFromMatrix(data) {
  const r = (i, j) => matrixAt(data, i, j);
  const pitch = Math.asin(Math.max(-1, Math.min(1, -r(1, 2))));
  const yaw = Math.atan2(r(0, 2), r(2, 2));
  const roll = Math.atan2(r(1, 0), r(1, 1));
  return { yaw: deg(yaw), pitch: deg(pitch), roll: deg(roll) };
}

export function translationFromMatrix(data) {
  return [matrixAt(data, 0, 3), matrixAt(data, 1, 3), matrixAt(data, 2, 3)];
}

// Inverse of eulerFromMatrix, for tests. Returns a flat 16 array in the layout
// matrixAt reads (column-major).
export function matrixFromEuler(yawD, pitchD, rollD, t = [0, 0, 0]) {
  const y = rad(yawD);
  const p = rad(pitchD);
  const r = rad(rollD);
  const ry = [[Math.cos(y), 0, Math.sin(y)], [0, 1, 0], [-Math.sin(y), 0, Math.cos(y)]];
  const rx = [[1, 0, 0], [0, Math.cos(p), -Math.sin(p)], [0, Math.sin(p), Math.cos(p)]];
  const rz = [[Math.cos(r), -Math.sin(r), 0], [Math.sin(r), Math.cos(r), 0], [0, 0, 1]];
  const mul = (a, b) => a.map((row) => b[0].map((_, j) => row.reduce((s, _v, k) => s + row[k] * b[k][j], 0)));
  const R = mul(mul(ry, rx), rz);
  const data = new Array(16).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) data[j * 4 + i] = R[i][j];
  for (let i = 0; i < 3; i++) data[3 * 4 + i] = t[i];
  data[15] = 1;
  return data;
}

// px is a sparse array: px[id] = [x, y] in pixels. Only EYE_REGION ids are read.
export function pixelsFromLandmarks(landmarks, width, height) {
  const px = new Array(478);
  for (const id of EYE_REGION) px[id] = [landmarks[id].x * width, landmarks[id].y * height];
  return px;
}

// eyeLm is the exported flat array of 84 numbers (42 normalized x, y pairs).
export function pixelsFromEyeLm(eyeLm, width, height) {
  const px = new Array(478);
  EYE_REGION.forEach((id, i) => {
    px[id] = [eyeLm[2 * i] * width, eyeLm[2 * i + 1] * height];
  });
  return px;
}

export function eyeLmFromLandmarks(landmarks) {
  const out = new Array(84);
  EYE_REGION.forEach((id, i) => {
    out[2 * i] = landmarks[id].x;
    out[2 * i + 1] = landmarks[id].y;
  });
  return out;
}

export function eyeAspectRatio(px, pts) {
  const [p1, p2, p3, p4, p5, p6] = pts.map((i) => px[i]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const width = dist(p1, p4);
  if (width === 0) return NaN;
  return (dist(p2, p6) + dist(p3, p5)) / (2 * width);
}

// (x, y) of the iris center in the eye's own frame, divided by eye width.
// x is 0 at the user's left corner and 1 at the right corner. y is positive down.
export function irisPosition(px, corners, center) {
  const a = px[corners[0]];
  const b = px[corners[1]];
  const ax = b[0] - a[0];
  const ay = b[1] - a[1];
  const length = Math.hypot(ax, ay);
  if (length === 0) return [NaN, NaN];
  const ux = ax / length;
  const uy = ay / length;
  const rx = px[center][0] - a[0];
  const ry = px[center][1] - a[1];
  const x = (rx * ux + ry * uy) / length;
  let nx = -uy;
  let ny = ux;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const y = (rx * nx + ry * ny) / length;
  return [x, y];
}

// All named features of one frame. matrix is the flat 16 array or null.
// Missing matrix or blendshapes give NaN fields.
export function computeFeatures(px, blinkR, blinkL, matrix) {
  const [xr, yr] = irisPosition(px, RIGHT_EYE_CORNERS, RIGHT_IRIS_CENTER);
  const [xl, yl] = irisPosition(px, LEFT_EYE_CORNERS, LEFT_IRIS_CENTER);
  const f = {
    iris_x_r: xr,
    iris_y_r: yr,
    iris_x_l: xl,
    iris_y_l: yl,
    ear_r: eyeAspectRatio(px, RIGHT_EAR_POINTS),
    ear_l: eyeAspectRatio(px, LEFT_EAR_POINTS),
    blink_r: blinkR ?? NaN,
    blink_l: blinkL ?? NaN,
    yaw: NaN,
    pitch: NaN,
    roll: NaN,
    head_tx: NaN,
    head_ty: NaN,
    head_tz: NaN,
  };
  if (matrix) {
    Object.assign(f, eulerFromMatrix(matrix));
    [f.head_tx, f.head_ty, f.head_tz] = translationFromMatrix(matrix);
  }
  const ix = (xl + xr) / 2;
  const iy = (yl + yr) / 2;
  f.ix2 = ix * ix;
  f.iy2 = iy * iy;
  f.ixiy = ix * iy;
  f.ix_yaw = (ix * f.yaw) / 10;
  f.iy_pitch = (iy * f.pitch) / 10;
  return f;
}

export function featureVector(features, setName) {
  return FEATURE_SETS[setName].map((n) => features[n]);
}

// Mean iris position over both eyes, used for the steady-gaze test.
export function irisMean(features) {
  return [(features.iris_x_l + features.iris_x_r) / 2, (features.iris_y_l + features.iris_y_r) / 2];
}
