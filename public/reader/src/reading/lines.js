// Layout in degrees and line grouping. Pure: no DOM.
export const LAYOUT_DEFAULTS = {
  distance_cm: 60, // assumed, so pages look the same for everyone
  pitch_deg: 4,
  font_deg: 0.7,
  min_pitch_deg: 3,
  max_lines: 4,
  min_lines: 3,
  margin_px: 48, // free space above and below the text block
  line_box_ratio: 1.4, // line box height per font px, for the block height
  words_per_line: 10, // width target: this many average words
};

// CSS px per degree of visual angle.
export function pxPerDeg(pxPerCm, distCm = LAYOUT_DEFAULTS.distance_cm) {
  return pxPerCm * distCm * Math.tan(Math.PI / 180);
}

// Height of n lines: n-1 pitches plus one line box.
export function blockHeight(n, pitchPx, fontPx, ratio = LAYOUT_DEFAULTS.line_box_ratio) {
  return (n - 1) * pitchPx + fontPx * ratio;
}

// Font and pitch for a page of `lines` lines in a viewport of height viewportH.
// Order: configured pitch, then smaller pitch down to the floor, then 3 lines.
export function planLayout({ pxPerCm, viewportH, lines = LAYOUT_DEFAULTS.max_lines, opts = {} }) {
  const o = { ...LAYOUT_DEFAULTS, ...opts };
  const ppd = pxPerDeg(pxPerCm, o.distance_cm);
  const fontPx = o.font_deg * ppd;
  const avail = viewportH - 2 * o.margin_px;
  const configured = o.pitch_deg * ppd;
  const floor = o.min_pitch_deg * ppd;
  const out = (n, pitch, extra) => ({
    px_per_deg: ppd,
    font_deg: o.font_deg,
    font_px: fontPx,
    pitch_deg_configured: o.pitch_deg,
    pitch_deg: pitch / ppd,
    pitch_px: pitch,
    pitch_reduced: pitch < configured - 1e-9,
    lines_requested: lines,
    lines: n,
    lines_dropped: n < lines,
    overflow: false,
    ...extra,
  });
  const fit = (n) => (avail - fontPx * o.line_box_ratio) / (n - 1); // largest pitch that fits n lines
  for (let n = lines; n >= o.min_lines; n--) {
    const p = Math.min(configured, fit(n));
    if (p >= floor - 1e-9) return out(n, p, {});
  }
  // Nothing fits at the floor: keep the floor and say so.
  return out(Math.min(lines, o.min_lines), floor, { overflow: true });
}

// boxes: [{ top, bottom }] in word order. Returns a line index per box, 0 at the top.
// Sort by top. A box starts a new line when its vertical center is below the
// current line's bottom edge minus half the line height.
export function groupLines(boxes) {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].top - boxes[b].top || (boxes[a].left ?? 0) - (boxes[b].left ?? 0));
  const out = new Array(boxes.length);
  let line = -1;
  let bottom = -Infinity;
  let height = 0;
  for (const i of order) {
    const b = boxes[i];
    const center = (b.top + b.bottom) / 2;
    if (line < 0 || center > bottom - height / 2) {
      line++;
      bottom = b.bottom;
      height = b.bottom - b.top;
    } else {
      bottom = Math.max(bottom, b.bottom);
      height = Math.max(height, b.bottom - b.top);
    }
    out[i] = line;
  }
  return out;
}

// Union of boxes: { left, top, right, bottom }.
export function unionBox(boxes) {
  return {
    left: Math.min(...boxes.map((b) => b.left)),
    top: Math.min(...boxes.map((b) => b.top)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  };
}

// Drift dot places. pre: center of the text block. post: lower right third.
export function driftDots(block) {
  const w = block.right - block.left;
  const h = block.bottom - block.top;
  return {
    pre: [block.left + w / 2, block.top + h / 2],
    post: [block.left + (w * 5) / 6, block.top + (h * 5) / 6],
  };
}
