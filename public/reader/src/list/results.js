// Results chart: dwell time per item by condition, one panel, SVG. No libraries.
// Caption under the plot (in the downloads); on the page chartBlock() shows it as HTML.
// chartTree() is pure (a small element tree), so tests run without a DOM; svgString() serializes it,
// renderSvg() builds DOM nodes, svgToPngBlob() draws it on a canvas for the PNG download.
// Presentation attributes only (no style attributes), so a strict CSP without 'unsafe-inline' is fine.
import { CONDITIONS } from "./analysis.js";

export const COLORS = { word: "#6B6B6B", pseudo_similar: "#B2182B", pseudo_dissimilar: "#E08214", scrambled: "#4D9221" };
// Chart labels, one array entry per line. The analysis keeps its own short labels.
export const LABELS = {
  word: ["Real words"],
  pseudo_similar: ["Similar-letter", "pseudowords"],
  pseudo_dissimilar: ["Dissimilar-letter", "pseudowords"],
  scrambled: ["Scrambled letters"],
};
export const CHART_W = 1200;
export const CHART_MIN_W = 900; // narrowest viewBox on the page; the condition labels still fit their slots
// Plot geometry in viewBox units. The caption block adds CAPTION_H below the axis labels.
const TOP = 100; // top of the plot area
const PLOT_H = 470;
const BELOW = 112; // x labels and n under the plot
const CAPTION_H = 118;
export const CHART_H = TOP + PLOT_H + BELOW + CAPTION_H; // 800, with the caption (PNG and SVG downloads)
export const CHART_H_NO_CAPTION = TOP + PLOT_H + BELOW; // 682, on the page, where the caption is HTML
export const TITLE = "How long the eyes stayed on each kind of item";
export const Y_LABEL = "Dwell time per item (ms)";
const INK = "#1A1A1A";
const DIM = "#5F5F5F";
const GRID = "#EEEEEE";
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

function niceStep(range, target = 7) {
  const raw = range / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

const fmt0 = (v) => (Number.isFinite(v) ? String(Math.round(v)) : "n/a");

// "session-2" -> "session 2", "pilot" -> "the pilot", anything else as is.
export function sessionName(listId) {
  const m = /^session-(\d+)$/.exec(listId ?? "");
  if (m) return `session ${m[1]}`;
  return listId === "pilot" ? "the pilot" : String(listId ?? "");
}

// The two caption lines under the chart.
export function captionText(pooled) {
  const k = pooled.sessions.length;
  const who = `One participant, ${k} session${k === 1 ? "" : "s"}.`;
  return [
    "Diamonds show the mean with its 95% confidence interval; dots are individual items.",
    k > 1 ? `${who} Sessions are scaled to a common mean dwell time.` : who,
  ];
}

// The small grey accuracy line, or null when no session has a guided-pass accuracy.
export function accuracyText(pooled) {
  const ok = pooled.sessions.filter((s) => Number.isFinite(s.guided_accuracy?.pct));
  if (!ok.length) return null;
  const ch = ok.map((s) => s.guided_accuracy.chance_pct).filter(Number.isFinite);
  const chance = ch.length ? ` (chance ${fmt0(ch.reduce((a, b) => a + b, 0) / ch.length)}%)` : "";
  if (pooled.sessions.length === 1) return `Gaze tracking check: ${fmt0(ok[0].guided_accuracy.pct)}% of guided items correctly identified${chance}.`;
  const parts = ok.map((s, i) => `${fmt0(s.guided_accuracy.pct)}%${i === 0 ? " of guided items correctly identified" : ""} in ${sessionName(s.list_id)}`);
  return `Gaze tracking check: ${parts.join(", ")}${chance}.`;
}

// pooled: the result of poolSessions(). Returns the element tree of the whole SVG.
// caption: false leaves out the caption block (the page shows it as HTML under the chart instead).
export function chartTree(pooled, { width = CHART_W, caption = true } = {}) {
  const height = caption ? CHART_H : CHART_H_NO_CAPTION;
  const L = 120;
  const R = width - 50;
  const T = TOP;
  const B = TOP + PLOT_H;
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
    grid.push(el("text", { x: L - 12, y: y(v) + 6, "text-anchor": "end", "font-size": 17, fill: DIM }, String(v)));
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
        return el("circle", { class: "dot", cx: round2(x0 + jx), cy: round2(y(it.dwell_adj_ms)), r: 5.5, fill: color, "fill-opacity": 0.22 });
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
      const d = 12;
      kids.push(el("path", { class: "mean", d: `M ${x0} ${round2(m - d)} L ${x0 + d} ${round2(m)} L ${x0} ${round2(m + d)} L ${x0 - d} ${round2(m)} Z`, fill: color, stroke: "#FFFFFF", "stroke-width": 2 }));
      // white halo keeps the label legible over the dots
      kids.push(el("text", { class: "mean-label", x: x0 + 24, y: round2(m + 7), "font-size": 21, "font-weight": 700, fill: INK, stroke: "#FFFFFF", "stroke-width": 6, "stroke-linejoin": "round", "paint-order": "stroke" }, `${fmt0(s.mean)} ms`));
    }
    // Labels: two lines at B + 36 and B + 60; a one-line label sits between them. n always at B + 90.
    const lines = LABELS[c] ?? [c];
    const y0 = lines.length > 1 ? B + 36 : B + 48;
    kids.push(
      el("text", { class: "label", x: x0, y: y0, "text-anchor": "middle", "font-size": 20, "font-weight": 700, fill: INK },
        lines.map((t, k) => el("tspan", { x: x0, dy: k === 0 ? 0 : 24 }, t)),
      ),
    );
    kids.push(el("text", { class: "n", x: x0, y: B + 90, "text-anchor": "middle", "font-size": 17, fill: DIM }, `n = ${s?.n ?? 0}`));
    return el("g", { class: "group", "data-condition": c }, kids);
  });

  const cap = [];
  if (caption) {
    const cy = B + BELOW;
    const [c1, c2] = captionText(pooled);
    cap.push(el("text", { class: "caption", x: 40, y: cy + 36, "font-size": 19, fill: INK }, c1));
    cap.push(el("text", { class: "caption", x: 40, y: cy + 64, "font-size": 19, fill: INK }, c2));
    const acc = accuracyText(pooled);
    if (acc) cap.push(el("text", { class: "accuracy", x: 40, y: cy + 96, "font-size": 16, fill: DIM }, acc));
  }

  return el(
    "svg",
    { xmlns: SVG_NS, width, height, viewBox: `0 0 ${width} ${height}`, "font-family": FONT, role: "img", "aria-label": TITLE },
    el("rect", { x: 0, y: 0, width, height, fill: "#FFFFFF" }),
    el("text", { class: "title", x: 40, y: 56, "font-size": 30, "font-weight": 700, fill: INK }, TITLE),
    el("g", { class: "grid" }, grid),
    el("text", { class: "axis-label", x: 36, y: (T + B) / 2, transform: `rotate(-90 36 ${(T + B) / 2})`, "text-anchor": "middle", "font-size": 18, fill: DIM }, Y_LABEL),
    groups,
    cap,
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

// One line of means, in the chart's words (for console and tests).
export function summaryLine(pooled) {
  return CONDITIONS.map((c) => `${LABELS[c].join(" ")} ${fmt0(pooled.by_condition[c]?.mean)} ms`).join(", ");
}

export const PNG_NAME = "dwell-by-condition.png";
export const SVG_NAME = "dwell-by-condition.svg";
export const CSV_NAME = "dwell-by-item.csv";

// Chart block with its download buttons (browser only). save(blobOrText, type, name) does the download.
// On the page the caption is HTML under the chart, so it stays readable on a narrow window;
// the PNG and SVG downloads carry the same caption inside the image.
export function chartBlock(pooled, save, h) {
  // A narrower viewBox on a narrow window keeps the labels larger; the downloads stay 1200 wide.
  const width = Math.round(Math.min(CHART_W, Math.max(CHART_MIN_W, globalThis.innerWidth ?? CHART_W)));
  const box = h("div", { class: "chart" });
  box.append(renderSvg(chartTree(pooled, { width, caption: false })));
  const acc = accuracyText(pooled);
  const fig = h(
    "figure",
    { class: "chart-fig" },
    box,
    h("figcaption", {}, captionText(pooled).map((t) => h("p", {}, t)), acc ? h("p", { class: "accuracy" }, acc) : null),
  );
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
