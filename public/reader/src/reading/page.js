// Reading page DOM. Lays out one passage in degrees, records word boxes, handles layout change.
import { planLayout, groupLines, unionBox, driftDots, LAYOUT_DEFAULTS } from "./lines.js";
import { splitWords } from "./passages.js";

const raf = () => new Promise((r) => requestAnimationFrame(r));
const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });

export class ReadingPage {
  // text: page text. pxPerCm0 and dpr0: from the geometry measure. now(): session ms.
  // onLayout(layout, reason), onScroll({ t_ms, x, y }): callbacks.
  constructor({ text, pageIndex, pxPerCm0, dpr0, opts = {}, now, onLayout, onScroll }) {
    this.words = splitWords(text);
    this.pageIndex = pageIndex;
    this.pxPerCm0 = pxPerCm0;
    this.dpr0 = dpr0;
    this.opts = { ...LAYOUT_DEFAULTS, ...opts };
    this.now = now;
    this.onLayout = onLayout;
    this.onScroll = onScroll;
    this.layouts = [];
    this.root = el("div", "");
    this.root.id = "reading";
    this.block = el("p", "rtext hidden");
    this.spans = this.words.map((w) => Object.assign(el("span", "w"), { textContent: w }));
    this.spans.forEach((s, i) => {
      if (i) this.block.append(" ");
      this.block.append(s);
    });
    this.root.append(this.block);
    this.hl = -1;
    this.dot = null;
    this.dotSpec = null;
    this.timer = null;
    this.pending = null;
    this.alive = false;
  }

  get boxes() {
    return this.layouts.length ? this.layouts[this.layouts.length - 1].words.map((w) => ({ index: w.index, left: w.box[0], top: w.box[1], right: w.box[2], bottom: w.box[3] })) : [];
  }

  get layoutId() {
    return this.layouts.length ? this.layouts[this.layouts.length - 1].layout_id : null;
  }

  // Waits for fonts and two frames, then records the first box set.
  async mount() {
    document.documentElement.classList.add("reading-on");
    document.body.append(this.root);
    this.alive = true;
    await document.fonts.ready;
    await raf();
    await raf();
    this.#record("initial");
    this.handlers = [
      [window, "resize", () => this.#changed()],
      [window, "scroll", () => this.#scrolled()],
    ];
    for (const [t, e, f] of this.handlers) t.addEventListener(e, f);
    this.ro = new ResizeObserver(() => this.#changed());
    this.ro.observe(document.documentElement);
    this.#watchDpr();
    this.poll = setInterval(() => this.#changed(), 500); // backstop: zoom does not always fire resize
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
    this.onScroll?.({ t_ms: this.now(), page_index: this.pageIndex, scroll_x: scrollX, scroll_y: scrollY });
    scrollTo(0, 0);
  }

  // A layout change is debounced. The first reason wins, zoom over resize.
  #changed() {
    if (!this.alive) return;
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

  // Sets size, width and position for the current viewport. Returns the plan with the measured line count.
  #fit() {
    const o = this.opts;
    const pxPerCm = (this.pxPerCm0 * this.dpr0) / devicePixelRatio; // zoom changes the physical size of a CSS px
    const vw = innerWidth;
    const vh = innerHeight;
    let plan = planLayout({ pxPerCm, viewportH: vh, lines: o.max_lines, opts: o });
    const b = this.block.style;
    b.fontSize = `${plan.font_px}px`;
    b.lineHeight = `${plan.pitch_px}px`;
    const avgCh = this.words.reduce((s, w) => s + w.length + 1, 0) / this.words.length;
    const maxW = vw - 2 * 48;
    const minW = plan.font_px * 8;
    let w = Math.min(maxW, o.words_per_line * avgCh * plan.font_px * 0.52);
    const lines = () => {
      b.width = `${w}px`;
      return Math.max(...groupLines(this.spans.map((s) => s.getBoundingClientRect()))) + 1;
    };
    let n = lines();
    while (n > o.max_lines && w < maxW) {
      w = Math.min(maxW, w * 1.05);
      n = lines();
    }
    while (n < o.min_lines && w > minW) {
      w *= 0.93;
      n = lines();
    }
    plan = planLayout({ pxPerCm, viewportH: vh, lines: Math.min(Math.max(n, o.min_lines), o.max_lines), opts: o });
    while (n > plan.lines && w < maxW) {
      w = Math.min(maxW, w * 1.05);
      n = lines();
    }
    plan = { ...plan, lines_measured: n, px_per_cm: pxPerCm, text_width_px: w };
    b.lineHeight = `${plan.pitch_px}px`;
    const lb = plan.font_px * o.line_box_ratio;
    const need = (n - 1) * plan.pitch_px + lb;
    b.left = `${(vw - w) / 2}px`;
    b.top = `${(vh - need) / 2 + lb / 2 - plan.pitch_px / 2}px`;
    return plan;
  }

  #record(reason) {
    const plan = this.#fit();
    const rects = this.spans.map((s) => s.getBoundingClientRect());
    const lineOf = groupLines(rects);
    const layout = {
      layout_id: `p${this.pageIndex}-${this.layouts.length}`,
      t_ms: this.now(),
      reason,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      px_per_cm: plan.px_per_cm,
      px_per_deg: plan.px_per_deg,
      font_deg: plan.font_deg,
      font_px: plan.font_px,
      pitch_deg_configured: plan.pitch_deg_configured,
      pitch_deg: plan.pitch_deg,
      pitch_px: plan.pitch_px,
      pitch_reduced: plan.pitch_reduced,
      lines: plan.lines_measured,
      lines_dropped: plan.lines_dropped,
      overflow: plan.overflow,
      text_width_px: plan.text_width_px,
      words: this.words.map((text, i) => ({ index: i, line: lineOf[i], text, length: text.length, box: [rects[i].left, rects[i].top, rects[i].right, rects[i].bottom] })),
    };
    this.layouts.push(layout);
    if (this.dot) this.#placeDot();
    this.onLayout?.(layout, reason);
  }

  get blockRect() {
    return unionBox(this.boxes);
  }

  setTextVisible(on) {
    this.block.classList.toggle("hidden", !on);
  }

  setHighlight(i) {
    if (this.hl >= 0) this.spans[this.hl].classList.remove("hl");
    this.hl = i;
    if (i >= 0) this.spans[i].classList.add("hl");
  }

  // Shows a countdown number beside the first word. null clears it.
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
    const d = driftDots(this.blockRect)[this.dotSpec];
    this.dot.style.left = `${d[0]}px`;
    this.dot.style.top = `${d[1]}px`;
  }

  // kind: "pre" or "post". Resolves with the dot position when it is clicked. It stays until then.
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

  // Free mode button, bottom right, outside the text block.
  addDone(label, onClick) {
    const b = Object.assign(el("button", "primary done"), { textContent: label });
    b.addEventListener("click", onClick);
    this.root.append(b);
    return b;
  }

  destroy() {
    this.alive = false;
    clearTimeout(this.timer);
    clearInterval(this.poll);
    for (const [t, e, f] of this.handlers ?? []) t.removeEventListener(e, f);
    this.ro?.disconnect();
    this.dprMq?.removeEventListener("change", this.dprFn);
    this.root.remove();
    document.documentElement.classList.remove("reading-on");
  }
}
