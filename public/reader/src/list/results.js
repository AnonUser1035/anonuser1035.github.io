// Results chart: dwell time per item by condition, one panel, SVG. No libraries.
// chartTree() is pure (a small element tree), so tests run without a DOM; svgString() serializes it,
// renderSvg() builds DOM nodes, svgToPngBlob() draws it on a canvas for the PNG download.
// Presentation attributes only (no style attributes), so a strict CSP without 'unsafe-inline' is fine.
import { CONDITIONS, CONDITION_LABELS } from "./analysis.js";

export const COLORS = { word: "#6B6B6B", pseudo_similar: "#B2182B", pseudo_dissimilar: "#E08214", scrambled: "#4D9221" };
export const CHART_W = 1200;
export const CHART_H = 760;
export const TITLE = "Dwell time by item type";
const INK = "#000000";
const DIM = "#6B6B6B";
const GRID = "#E6E6E6";
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";
const SVG_NS = "http://www.w3.org/2000/svg";

const el = (tag, attrs = {}, ...children) => ({ tag, attrs, children: children.flat().filter((c) => c != null) });

// Seeded generator (mulberry32) and a string hash, so the dots sit in the same place every time.
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function niceStep(range, target = 6) {
  const raw = range / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

const fmt0 = (v) => (Number.isFinite(v) ? String(Math.round(v)) : "n/a");

export function subtitleText(pooled) {
  const ids = pooled.sessions.map((s) => s.list_id).join(", ");
  const tail = pooled.sessions.length > 1 ? "scaled to a common session mean" : "1 session";
  return `Mean \u00b1 95% CI over items; dots = items. Sessions: ${ids}, ${tail}`;
}

export function footerText(pooled) {
  const parts = pooled.sessions.map((s, i) => `S${i + 1} ${fmt0(s.guided_accuracy?.pct)}%`);
  const ch = pooled.sessions.map((s) => s.guided_accuracy?.chance_pct).filter(Number.isFinite);
  const chance = ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : NaN;
  return `Guided-pass item accuracy: ${parts.join(", ")} (chance ${fmt0(chance)}%)`;
}

// pooled: the result of poolSessions(). Returns the element tree of the whole SVG.
export function chartTree(pooled, { width = CHART_W, height = CHART_H } = {}) {
  const L = 130;
  const R = width - 70;
  const T = 130;
  const B = height - 150;
  const items = pooled.items.filter((it) => CONDITIONS.includes(it.condition) && Number.isFinite(it.dwell_adj_ms));
  const stats = pooled.by_condition;
  const top = Math.max(1, ...items.map((it) => it.dwell_adj_ms), ...CONDITIONS.map((c) => stats[c]?.ci_hi).filter(Number.isFinite));
  const step = niceStep(top);
  const ymax = Math.ceil((top * 1.04) / step) * step;
  const y = (v) => B - (v / ymax) * (B - T);
  const slot = (R - L) / CONDITIONS.length;
  const cx = (i) => L + slot * (i + 0.5);

  const grid = [];
  for (let v = 0; v <= ymax + 1e-9; v += step) {
    grid.push(el("line", { x1: L, x2: R, y1: y(v), y2: y(v), stroke: v === 0 ? "#BDBDBD" : GRID, "stroke-width": 1 }));
    grid.push(el("text", { x: L - 12, y: y(v) + 5, "text-anchor": "end", "font-size": 15, fill: DIM }, String(v)));
  }

  const groups = CONDITIONS.map((c, i) => {
    const color = COLORS[c];
    const s = stats[c];
    const x0 = cx(i);
    const dots = items
      .filter((it) => it.condition === c)
      .map((it) => {
        const r = rng(hash(`${it.session_id}|${it.item_id}`));
        const jx = (r() - 0.5) * slot * 0.42;
        return el("circle", { class: "dot", cx: round2(x0 + jx), cy: round2(y(it.dwell_adj_ms)), r: 4.5, fill: color, "fill-opacity": 0.28 });
      });
    const kids = [el("g", { class: "dots" }, dots)];
    if (Number.isFinite(s?.mean)) {
      const m = y(s.mean);
      if (Number.isFinite(s.ci_half)) {
        const lo = y(s.ci_lo);
        const hi = y(s.ci_hi);
        kids.push(
          el("g", { class: "ci", stroke: color, "stroke-width": 3, "stroke-linecap": "round" },
            el("line", { x1: x0, x2: x0, y1: round2(lo), y2: round2(hi) }),
            el("line", { x1: x0 - 14, x2: x0 + 14, y1: round2(lo), y2: round2(lo) }),
            el("line", { x1: x0 - 14, x2: x0 + 14, y1: round2(hi), y2: round2(hi) }),
          ),
        );
      }
      const d = 11;
      kids.push(el("path", { class: "mean", d: `M ${x0} ${round2(m - d)} L ${x0 + d} ${round2(m)} L ${x0} ${round2(m + d)} L ${x0 - d} ${round2(m)} Z`, fill: color, stroke: "#FFFFFF", "stroke-width": 2 }));
      // white halo keeps the label legible over the dots
      kids.push(el("text", { class: "mean-label", x: x0 + 22, y: round2(m + 6), "font-size": 18, "font-weight": 600, fill: INK, stroke: "#FFFFFF", "stroke-width": 5, "stroke-linejoin": "round", "paint-order": "stroke" }, `${fmt0(s.mean)} ms`));
    }
    kids.push(el("text", { class: "label", x: x0, y: B + 34, "text-anchor": "middle", "font-size": 19, "font-weight": 600, fill: INK }, CONDITION_LABELS[c]));
    kids.push(el("text", { class: "n", x: x0, y: B + 58, "text-anchor": "middle", "font-size": 15, fill: DIM }, `n = ${s?.n ?? 0}`));
    return el("g", { class: "group", "data-condition": c }, kids);
  });

  return el(
    "svg",
    { xmlns: SVG_NS, width, height, viewBox: `0 0 ${width} ${height}`, "font-family": FONT, role: "img", "aria-label": TITLE },
    el("rect", { x: 0, y: 0, width, height, fill: "#FFFFFF" }),
    el("text", { class: "title", x: 60, y: 58, "font-size": 30, "font-weight": 700, fill: INK }, TITLE),
    el("text", { class: "subtitle", x: 60, y: 92, "font-size": 17, fill: DIM }, subtitleText(pooled)),
    el("g", { class: "grid" }, grid),
    el("text", { x: 34, y: (T + B) / 2, transform: `rotate(-90 34 ${(T + B) / 2})`, "text-anchor": "middle", "font-size": 16, fill: DIM }, "Dwell time per item (ms)"),
    groups,
    el("text", { class: "footer", x: 60, y: height - 36, "font-size": 15, fill: DIM }, footerText(pooled)),
  );
}

const round2 = (v) => Math.round(v * 100) / 100;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function svgString(node) {
  if (typeof node === "string") return esc(node);
  const attrs = Object.entries(node.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  if (!node.children.length) return `<${node.tag}${attrs}/>`;
  return `<${node.tag}${attrs}>${node.children.map(svgString).join("")}</${node.tag}>`;
}

export function chartSvgString(pooled) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${svgString(chartTree(pooled))}\n`;
}

// DOM nodes from the tree (browser only).
export function renderSvg(node, doc = document) {
  if (typeof node === "string") return doc.createTextNode(node);
  const e = doc.createElementNS(SVG_NS, node.tag);
  for (const [k, v] of Object.entries(node.attrs)) if (k !== "xmlns") e.setAttribute(k, String(v));
  for (const c of node.children) e.append(renderSvg(c, doc));
  return e;
}

// PNG of the chart at `scale` x (browser only). A data: URL keeps it inside img-src 'self' data:.
export function svgToPngBlob(pooled, scale = 2) {
  const svg = svgString(chartTree(pooled));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = CHART_W * scale;
      c.height = CHART_H * scale;
      const g = c.getContext("2d");
      g.fillStyle = "#FFFFFF";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
    };
    img.onerror = () => reject(new Error("the chart could not be drawn"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

// One line of means, for the finish screen and the viewer.
export function summaryLine(pooled) {
  return CONDITIONS.map((c) => `${CONDITION_LABELS[c]} ${fmt0(pooled.by_condition[c]?.mean)} ms`).join(", ");
}

export const PNG_NAME = "dwell-by-condition.png";
export const SVG_NAME = "dwell-by-condition.svg";
export const CSV_NAME = "dwell-by-item.csv";

// Chart block with its download buttons (browser only). save(blobOrText, type, name) does the download.
export function chartBlock(pooled, save, h) {
  const fig = h("div", { class: "chart" });
  fig.append(renderSvg(chartTree(pooled)));
  const png = h("button", {}, "Download chart (PNG)");
  png.addEventListener("click", async () => {
    try {
      save(await svgToPngBlob(pooled, 2), "image/png", PNG_NAME);
    } catch (e) {
      png.textContent = `PNG failed: ${e.message}`;
    }
  });
  const svg = h("button", {}, "Download chart (SVG)");
  svg.addEventListener("click", () => save(chartSvgString(pooled), "image/svg+xml", SVG_NAME));
  return { fig, png, svg };
}
