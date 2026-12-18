// Per-page count in the free pass: the answer bar's geometry and the true answers. Pure: no DOM.
export const COUNT_MODES = ["page", "list"];
export const COUNT_PROMPT = "Non-words on this page?";

// Sizes in degrees (converted with the page's px per degree). Buttons have a px floor so they stay clickable.
export const COUNT_BAR = {
  clear_deg: 1, // free space between the lowest item box and the bar, at least
  pad_deg: 0.25, // free space between the bar and the bottom edge of the viewport
  btn_w_deg: 0.95,
  btn_h_deg: 0.8,
  btn_gap_deg: 0.2,
  btn_font_deg: 0.42,
  prompt_font_deg: 0.36,
  prompt_gap_deg: 0.15,
  min_btn_px: 28,
};

const isNonWord = (it) => !!it && it.condition !== "word";

// Number of items on a page that are not words (condition other than "word", i.e. is_word false).
export function pageAnswer(items, itemIndices) {
  return itemIndices.reduce((n, i) => n + (isNonWord(items[i]) ? 1 : 0), 0);
}

// Bar below the grid, centered across. itemBoxes: [[l, t, r, b]] of the page's items. n: items on the page.
// gridBottom (optional): bottom of the full grid's last row in px, so a short page keeps the bar in place.
// Buttons 0..n in one row under the prompt. Vertically the bar is centered in the band from
// (lowest item bottom + clear_deg) to (viewport bottom - pad_deg). If the band is too short the bar
// keeps its clearance and `fits` is false.
// Returns { box, prompt_box, buttons: [{ value, box }], font_px, prompt_font_px, clear_px, fits }.
export function countBarLayout({ itemBoxes, viewport, pxPerDeg, n, gridBottom = -Infinity, spec = {} }) {
  const s = { ...COUNT_BAR, ...spec };
  const [W, H] = viewport;
  const d = (deg) => deg * pxPerDeg;
  const btnH = Math.max(s.min_btn_px, d(s.btn_h_deg));
  const btnW = Math.max(s.min_btn_px, d(s.btn_w_deg));
  const gap = d(s.btn_gap_deg);
  const promptFont = d(s.prompt_font_deg);
  const promptH = promptFont * 1.3;
  const promptGap = d(s.prompt_gap_deg);
  const k = n + 1;
  const rowW = k * btnW + (k - 1) * gap;
  const barH = promptH + promptGap + btnH;
  const lowest = Math.max(gridBottom, ...itemBoxes.map((b) => b[3]));
  const minTop = lowest + d(s.clear_deg);
  const maxBottom = H - d(s.pad_deg);
  const top = maxBottom - minTop >= barH ? minTop + (maxBottom - minTop - barH) / 2 : minTop;
  const left = W / 2 - rowW / 2;
  const box = [left, top, left + rowW, top + barH];
  const bTop = top + promptH + promptGap;
  const buttons = Array.from({ length: k }, (_, v) => {
    const l = left + v * (btnW + gap);
    return { value: v, box: [l, bTop, l + btnW, bTop + btnH] };
  });
  return {
    box,
    prompt_box: [left, top, left + rowW, top + promptH],
    buttons,
    font_px: Math.max(12, d(s.btn_font_deg)),
    prompt_font_px: promptFont,
    clear_px: top - lowest,
    fits: top >= minTop - 1e-9 && box[3] <= H + 1e-9 && left >= 0 && box[2] <= W,
  };
}

// One free-page answer as stored in the run. t_ms: session ms of the click or key.
export function pageCountRecord(items, pageIndex, itemIndices, count, tMs, input) {
  const answer = pageAnswer(items, itemIndices);
  return { page_index: pageIndex, item_indices: itemIndices.slice(), count, answer, difference: count - answer, t_ms: tMs, input };
}
