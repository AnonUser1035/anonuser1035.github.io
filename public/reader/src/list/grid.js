// Item grid in degrees and pagination. Pure: no DOM.
import { pxPerDeg } from "../reading/lines.js";
import { LIST_DEFAULTS } from "./lists.js";

// How many centers of spacing `step` fit in `avail` px when each item is `size` px wide.
// The first and last item boxes touch the edges of `avail` at most.
export function fitCount(avail, size, step) {
  if (avail < size) return 0;
  return Math.floor((avail - size) / step + 1e-9) + 1;
}

// itemW, itemH: widest and tallest item box in px at the planned font size.
// Returns the plan: sizes in px, columns, rows, pages and the center of slot 0.
export function planGrid({ pxPerCm, viewportW, viewportH, itemW, itemH, n, opts = {} }) {
  const o = { ...LIST_DEFAULTS, ...opts };
  const ppd = pxPerDeg(pxPerCm, o.distance_cm);
  const col = o.col_deg * ppd;
  const row = o.row_deg * ppd;
  const margin = o.margin_deg * ppd;
  const availW = viewportW - 2 * margin;
  const availH = viewportH - 2 * margin;
  const c = fitCount(availW, itemW, col);
  const r = fitCount(availH, itemH, row);
  const cols = Math.max(1, c);
  const rows = Math.max(1, r);
  const perPage = cols * rows;
  return {
    px_per_cm: pxPerCm,
    px_per_deg: ppd,
    distance_cm: o.distance_cm,
    font_deg: o.font_deg,
    font_px: o.font_deg * ppd,
    col_deg: o.col_deg,
    col_px: col,
    row_deg: o.row_deg,
    row_px: row,
    margin_deg: o.margin_deg,
    margin_px: margin,
    item_w_px: itemW,
    item_h_px: itemH,
    viewport: [viewportW, viewportH],
    cols,
    rows,
    per_page: perPage,
    n_items: n,
    pages: Math.max(1, Math.ceil(n / perPage)),
    overflow: c < 1 || r < 1,
    origin: gridOrigin(cols, rows, col, row, viewportW, viewportH),
  };
}

// Center of slot (0, 0) for a grid centered in the viewport.
export function gridOrigin(cols, rows, colPx, rowPx, viewportW, viewportH) {
  return [viewportW / 2 - ((cols - 1) * colPx) / 2, viewportH / 2 - ((rows - 1) * rowPx) / 2];
}

// Item indices on page p, in presentation order.
export function pageItems(plan, p) {
  const start = p * plan.per_page;
  const out = [];
  for (let i = start; i < Math.min(plan.n_items, start + plan.per_page); i++) out.push(i);
  return out;
}

// Slot of the k-th item on a page: row-major, left to right then top to bottom.
export function slotOf(plan, k) {
  return { slot: k, row: Math.floor(k / plan.cols), col: k % plan.cols };
}

// Center of slot k. origin, colPx and rowPx default to the plan's; a re-layout passes new ones.
export function slotCenter(plan, k, origin = plan.origin, colPx = plan.col_px, rowPx = plan.row_px) {
  const { row, col } = slotOf(plan, k);
  return [origin[0] + col * colPx, origin[1] + row * rowPx];
}

// Every box inside [margin, W - margin] x [margin, H - margin]. boxes: [[l, t, r, b]].
export function boxesInside(boxes, viewportW, viewportH, marginPx, tol = 0.5) {
  return boxes.every(([l, t, r, b]) => l >= marginPx - tol && t >= marginPx - tol && r <= viewportW - marginPx + tol && b <= viewportH - marginPx + tol);
}
