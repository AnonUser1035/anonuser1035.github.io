// List page DOM. Lays out the items of one pass in a degree grid, page by page, and records item boxes.
import { planGrid, pageItems, slotOf, gridOrigin } from "./grid.js";
import { LIST_DEFAULTS } from "./lists.js";
import { pxPerDeg, unionBox, driftDots } from "../reading/lines.js";
import { countBarLayout, COUNT_PROMPT } from "./count.js";

const raf = () => new Promise((r) => requestAnimationFrame(r));
const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });

export class ListPage {
  // items: list items in order. pass: "guided" or "free". pxPerCm0, dpr0: from the geometry measure.
  // now(): session ms. onLayout(layout, reason), onScroll(record): callbacks. info: show the plan (preview).
  constructor({ items, pass, pxPerCm0, dpr0, opts = {}, now, onLayout, onScroll, onBarMisfit, info = false }) {
    this.items = items;
    this.pass = pass;
    this.pxPerCm0 = pxPerCm0;
    this.dpr0 = dpr0;
    this.opts = { ...LIST_DEFAULTS, ...opts };
    this.now = now;
    this.onLayout = onLayout;
    this.onScroll = onScroll;
    this.onBarMisfit = onBarMisfit;
    this.bar = null;
    this.root = el("div", "");
    this.root.id = "listing";
    this.grid = el("div", "lgrid hidden");
    this.spans = items.map((it) => Object.assign(el("span", "litem"), { textContent: it.text }));
    this.grid.append(...this.spans);
    this.root.append(this.grid);
    this.info = info ? el("div", "preview-info") : null;
    if (this.info) this.root.append(this.info);
    this.plan = null;
    this.pageIndex = null;
    this.itemIdx = [];
    this.layouts = [];
    this.hl = -1;
    this.dot = null;
    this.dotSpec = null;
    this.alive = false;
  }

  get pxPerCm() {
    return (this.pxPerCm0 * this.dpr0) / devicePixelRatio; // zoom changes the physical size of a CSS px
  }

  #setFont() {
    const px = this.opts.font_deg * pxPerDeg(this.pxPerCm, this.opts.distance_cm);
    for (const s of this.spans) s.style.fontSize = `${px}px`;
  }

  // Waits for fonts and two frames, measures the widest and tallest item, then plans the grid.
  async mount() {
    document.documentElement.classList.add("reading-on");
    document.body.append(this.root);
    this.alive = true;
    await document.fonts.ready;
    this.#setFont();
    for (const s of this.spans) Object.assign(s.style, { display: "", left: "50%", top: "50%" });
    await raf();
    await raf();
    const rects = this.spans.map((s) => s.getBoundingClientRect());
    this.plan = planGrid({
      pxPerCm: this.pxPerCm,
      viewportW: innerWidth,
      viewportH: innerHeight,
      itemW: Math.max(...rects.map((r) => r.width)),
      itemH: Math.max(...rects.map((r) => r.height)),
      n: this.items.length,
      opts: this.opts,
    });
    for (const s of this.spans) s.style.display = "none";
    this.handlers = [
      [window, "resize", () => this.#changed()],
      [window, "scroll", () => this.#scrolled()],
    ];
    for (const [t, e, f] of this.handlers) t.addEventListener(e, f);
    this.#watchDpr();
    this.poll = setInterval(() => this.#changed(), 500); // backstop: zoom does not always fire resize
  }

  // Shows page p (items still hidden until setVisible). Returns the page's layout list.
  showPage(p) {
    this.setHighlight(-1);
    this.pageIndex = p;
    this.itemIdx = pageItems(this.plan, p);
    const on = new Set(this.itemIdx);
    this.spans.forEach((s, i) => (s.style.display = on.has(i) ? "" : "none"));
    this.layouts = [];
    this.#record("initial");
    return this.layouts;
  }

  // Places the page's items in their slots for the current viewport and records the boxes.
  #record(reason) {
    const o = this.opts;
    const ppc = this.pxPerCm;
    const ppd = pxPerDeg(ppc, o.distance_cm);
    const col = o.col_deg * ppd;
    const row = o.row_deg * ppd;
    this.#setFont();
    const origin = gridOrigin(this.plan.cols, this.plan.rows, col, row, innerWidth, innerHeight);
    const placed = this.itemIdx.map((i, k) => {
      const s = slotOf(this.plan, k);
      const center = [origin[0] + s.col * col, origin[1] + s.row * row];
      this.spans[i].style.left = `${center[0]}px`;
      this.spans[i].style.top = `${center[1]}px`;
      return { i, s, center };
    });
    const layout = {
      layout_id: `${this.pass[0]}${this.pageIndex}-${this.layouts.length}`,
      t_ms: this.now(),
      reason,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      px_per_cm: ppc,
      px_per_deg: ppd,
      font_px: o.font_deg * ppd,
      col_px: col,
      row_px: row,
      margin_px: o.margin_deg * ppd,
      origin,
      items: placed.map(({ i, s, center }) => {
        const r = this.spans[i].getBoundingClientRect();
        return { item_index: i, item_id: this.items[i].item_id, text: this.items[i].text, ...s, center, box: [r.left, r.top, r.right, r.bottom] };
      }),
    };
    this.layouts.push(layout);
    if (this.dot) this.#placeDot();
    if (this.bar) this.#placeBar();
    if (this.info) {
      const p = this.plan;
      this.info.textContent =
        `PREVIEW, no camera, no gaze recorded\n` +
        `${this.pass} pass, page ${this.pageIndex + 1} of ${p.pages}: ${p.cols} cols x ${p.rows} rows = ${p.per_page} per page${p.overflow ? " (OVERFLOW)" : ""}\n` +
        `viewport ${innerWidth} x ${innerHeight}, ${ppd.toFixed(1)} px/deg, font ${layout.font_px.toFixed(1)} px, col ${col.toFixed(0)} px, row ${row.toFixed(0)} px, margin ${layout.margin_px.toFixed(0)} px`;
      window.__listPreview = { plan: p, layout };
    }
    this.onLayout?.(layout, reason);
  }

  #watchDpr() {
    this.dprMq?.removeEventListener("change", this.dprFn);
    this.dprMq = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    this.dprFn = () => {
      this.#watchDpr();
      this.#changed();
    };
    this.dprMq.addEventListener("change", this.dprFn);
  }

  #scrolled() {
    if (!this.alive || (scrollX === 0 && scrollY === 0)) return;
    this.onScroll?.({ t_ms: this.now(), pass: this.pass, page_index: this.pageIndex, scroll_x: scrollX, scroll_y: scrollY });
    scrollTo(0, 0);
  }

  // A layout change is debounced. The first reason wins, zoom over resize. Slots stay, the grid recenters.
  #changed() {
    if (!this.alive || this.pageIndex == null) return;
    const last = this.layouts[this.layouts.length - 1];
    if (last && last.viewport[0] === innerWidth && last.viewport[1] === innerHeight && last.dpr === devicePixelRatio) return;
    const reason = last && last.dpr !== devicePixelRatio ? "zoom" : "resize";
    if (this.pending !== "zoom") this.pending = reason;
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      await raf();
      await raf();
      if (!this.alive) return;
      const why = this.pending;
      this.pending = null;
      this.#record(why);
    }, 150);
  }

  // Current page boxes for click lookup: [{ index (item_index), left, top, right, bottom }].
  get boxes() {
    const l = this.layouts[this.layouts.length - 1];
    return l ? l.items.map((it) => ({ index: it.item_index, left: it.box[0], top: it.box[1], right: it.box[2], bottom: it.box[3] })) : [];
  }

  get layoutId() {
    return this.layouts.length ? this.layouts[this.layouts.length - 1].layout_id : null;
  }

  setVisible(on) {
    this.grid.classList.toggle("hidden", !on);
  }

  // i: item index in the list, -1 clears.
  setHighlight(i) {
    if (this.hl >= 0) this.spans[this.hl].classList.remove("hl");
    this.hl = i;
    if (i >= 0) this.spans[i].classList.add("hl");
  }

  // Countdown number left of the page's first item. null clears it.
  countdown(text) {
    if (!this.cd) {
      this.cd = el("div", "countdown");
      this.root.append(this.cd);
    }
    this.cd.hidden = text == null;
    if (text != null) {
      const b = this.boxes[0];
      this.cd.textContent = text;
      this.cd.style.left = `${Math.max(40, b.left - 60)}px`;
      this.cd.style.top = `${(b.top + b.bottom) / 2}px`;
    }
  }

  #placeDot() {
    const d = driftDots(unionBox(this.boxes))[this.dotSpec];
    this.dot.style.left = `${d[0]}px`;
    this.dot.style.top = `${d[1]}px`;
  }

  // kind: "pre" (grid center) or "post" (lower right third). Resolves when clicked.
  showDot(kind) {
    this.dotSpec = kind;
    this.dot = el("div", "drift");
    this.dot.dataset.drift = kind;
    this.#placeDot();
    this.root.append(this.dot);
    return new Promise((resolve) => {
      this.dot.addEventListener("pointerdown", () => {
        const pos = [parseFloat(this.dot.style.left), parseFloat(this.dot.style.top)];
        this.dot.remove();
        this.dot = null;
        resolve(pos);
      });
    });
  }

  // Free pass button, bottom right in the margin band, outside the grid. Resolves with value, then goes.
  button(label, value) {
    const b = Object.assign(el("button", "primary done"), { textContent: label });
    this.root.append(b);
    return new Promise((resolve) =>
      b.addEventListener("click", () => {
        b.remove();
        resolve(value);
      }),
    );
  }

  // Count bar geometry for the current layout, stored on that layout as count_bar.
  #placeBar() {
    const l = this.layouts[this.layouts.length - 1];
    // Anchored to the full grid's bottom row, so a short last page keeps the bar where it was.
    const gridBottom = l.origin[1] + (this.plan.rows - 1) * l.row_px + this.plan.item_h_px / 2;
    const g = countBarLayout({ itemBoxes: l.items.map((it) => it.box), viewport: l.viewport, pxPerDeg: l.px_per_deg, n: this.bar.n, gridBottom });
    l.count_bar = { n: this.bar.n, box: g.box, prompt_box: g.prompt_box, buttons: g.buttons, clear_px: g.clear_px, fits: g.fits };
    const at = (node, [x0, y0, x1, y1]) => Object.assign(node.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    at(this.bar.prompt, g.prompt_box);
    this.bar.prompt.style.fontSize = `${g.prompt_font_px}px`;
    this.bar.prompt.style.lineHeight = `${g.prompt_box[3] - g.prompt_box[1]}px`;
    g.buttons.forEach((b, v) => {
      at(this.bar.buttons[v], b.box);
      this.bar.buttons[v].style.fontSize = `${g.font_px}px`;
    });
    if (!g.fits) this.onBarMisfit?.(l.count_bar);
  }

  // Free pass count bar in the bottom margin: prompt and buttons 0..n. Digits 0-9 work too (only when n <= 9).
  // Resolves with { count, input: "click" | "key", t_ms, layout_id }, then goes.
  countBar(n) {
    const wrap = el("div", "countbar");
    const prompt = Object.assign(el("div", "count-prompt"), { textContent: COUNT_PROMPT });
    const buttons = Array.from({ length: n + 1 }, (_, v) => {
      const b = Object.assign(el("button", "count-btn"), { textContent: String(v), type: "button" });
      b.dataset.count = String(v);
      return b;
    });
    wrap.append(prompt, ...buttons);
    this.root.append(wrap);
    this.bar = { n, wrap, prompt, buttons };
    this.#placeBar();
    return new Promise((resolve) => {
      let done = false;
      const finish = (count, input) => {
        if (done) return;
        done = true;
        const t_ms = this.now();
        removeEventListener("keydown", onKey, true);
        wrap.remove();
        this.bar = null;
        resolve({ count, input, t_ms, layout_id: this.layoutId });
      };
      const onKey = (e) => {
        if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || n > 9 || !/^[0-9]$/.test(e.key)) return;
        const v = Number(e.key);
        if (v > n) return;
        e.preventDefault();
        finish(v, "key");
      };
      addEventListener("keydown", onKey, true);
      buttons.forEach((b, v) => b.addEventListener("click", () => finish(v, "click")));
    });
  }

  destroy() {
    this.alive = false;
    clearTimeout(this.timer);
    clearInterval(this.poll);
    for (const [t, e, f] of this.handlers ?? []) t.removeEventListener(e, f);
    this.dprMq?.removeEventListener("change", this.dprFn);
    this.root.remove();
    document.documentElement.classList.remove("reading-on");
  }
}
