// Validation points: off the default calibration grid, in the middle band.
export const VALIDATION_FRACTIONS = [
  [0.3, 0.3],
  [0.7, 0.3],
  [0.3, 0.7],
  [0.7, 0.7],
  [0.5, 0.38],
];

// Point ids start after the calibration ids so they never collide.
export function validationPoints(width, height, fractions = VALIDATION_FRACTIONS, idStart = 100) {
  return fractions.map(([fx, fy], i) => ({ point: idStart + i, fx, fy, x: fx * width, y: fy * height }));
}
