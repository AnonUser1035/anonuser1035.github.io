// Screen geometry: CSS px per cm, px to degrees, and the change detector.
export const CARD_WIDTH_CM = 8.56;
export const ASSUMED_DISTANCE_CM = 60;

export function pxPerCmFromCard(boxWidthPx) {
  return boxWidthPx / CARD_WIDTH_CM;
}

export function pxPerCmFromDiagonal(inches, screenWidth, screenHeight) {
  return Math.hypot(screenWidth, screenHeight) / (inches * 2.54);
}

// Visual angle of an error of px CSS px at distanceCm.
export function pxToDeg(px, pxPerCm, distanceCm) {
  return (Math.atan(px / pxPerCm / distanceCm) * 180) / Math.PI;
}

export function displayFacts(method, pxPerCm, win, screen, nowMs) {
  return {
    method,
    css_px_per_cm: pxPerCm,
    device_pixel_ratio: win.devicePixelRatio,
    inner_width: win.innerWidth,
    inner_height: win.innerHeight,
    screen_width: screen.width,
    screen_height: screen.height,
    measured_at_ms: nowMs,
  };
}

// base and now are { dpr, w, h }. Returns the list of changes: "zoom", "resize".
export function geometryChanges(base, now, tol = 2) {
  const out = [];
  if (now.dpr !== base.dpr) out.push("zoom");
  if (Math.abs(now.w - base.w) > tol || Math.abs(now.h - base.h) > tol) out.push("resize");
  return out;
}
