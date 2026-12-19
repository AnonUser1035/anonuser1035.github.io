// List flow: instructions, then per pass an intro and its pages (drift dot, items), a last drift dot,
// then the count task (count=list) or, with count=page, a count per free page. Returns the list run record (see export.js).
import { ListPage } from "./page.js";
import { createItemRecord } from "./schedule.js";
import { advanceGuided, markHidden } from "../reading/schedule.js";
import { lookupWord } from "../reading/clicks.js";
import { pageCountRecord } from "./count.js";

const perPage = (settings) => (settings.count ?? "page") === "page";

export function listInstructions(settings) {
  const pp = perPage(settings);
  return [
    "Keep your head still and move only your eyes.",
    "You will see a grid of letter strings. Some are real English words; the rest are not.",
    "Before each page a yellow dot appears. Look at it and click it.",
    settings.guided ? "Guided pass first: a yellow highlight moves from item to item by itself. Look at each highlighted item until the highlight moves on." : null,
    `${settings.guided ? "Free pass next" : "Free pass"}: read the items in order, left to right and top to bottom, at your own pace. Decide silently whether each one is a real word.`,
    pp
      ? "At the bottom of each free-pass page, click how many items on that page were not real words, or press that number key. This opens the next page."
      : "Press Next page to go on, and Done on the last page. At the end you will be asked how many items were not real words.",
    "Stay in full screen and do not change the browser zoom.",
  ].filter(Boolean);
}

// [title, ...lines] shown before each pass.
const INTRO = {
  guided: ["Guided pass", "Each page starts with a yellow dot, and one more follows the last page. Look at each dot and click it.", "After a short countdown, look at each item while it is highlighted. The highlight moves on by itself.", "The pages move on by themselves; no other clicks are needed."],
  free: ["Free pass", "Each page starts with a yellow dot, and one more follows the last page. Look at each dot and click it.", "Read every item in order, left to right and top to bottom, at your own pace.", "Count the items that are not real English words.", "Press Next page at the bottom right, and Done on the last page."],
  free_page: ["Free pass", "Each page starts with a yellow dot, and one more follows the last page. Look at each dot and click it.", "Read every item in order, left to right and top to bottom, at your own pace.", "Count the items on the page that are not real English words.", "Then click that number at the bottom of the screen, or press the number key. This opens the next page."],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (v) => Math.round(v * 1000) / 1000;

// ctx: { S, now, logEvent, root, UI, warnEl, list, warnings, settings, recalibration_offer, preview }
export async function runList(ctx) {
  const { S, now, logEvent, root, UI, warnEl, list, settings } = ctx;
  const R = {
    list,
    warnings: ctx.warnings ?? [],
    settings,
    passes: [],
    clicks: [],
    scroll_events: [],
    timeline: [],
    task: null,
    attempt_used: S.attempt || null,
    recalibration_offer: ctx.recalibration_offer ?? { shown: false, choice: null },
    preview: !!ctx.preview,
  };
  let seg = null;
  const close = () => {
    if (seg && seg.offset_ms == null) seg.offset_ms = r3(now());
    seg = null;
  };
  const open = (type, page_index = null, mode = null) => {
    close();
    seg = { type, page_index, mode, onset_ms: r3(now()), offset_ms: null };
    R.timeline.push(seg);
  };
  const cur = { pass: null, pageIndex: null, rec: null, page: null, visible: false };

  // Every click to the end of the flow. Clicks are known targets, never reading events.
  const onDown = (e) => {
    const dot = e.target.closest?.(".drift");
    const cnt = e.target.closest?.(".count-btn");
    const item = cur.page && cur.visible ? lookupWord([e.clientX, e.clientY], cur.page.boxes) : null;
    R.clicks.push({
      t_ms: r3((e.timeStamp || performance.now()) - S.t0),
      x: Math.round(e.clientX * 100) / 100,
      y: Math.round(e.clientY * 100) / 100,
      kind: dot ? "drift" : cnt ? "count" : "other",
      drift: dot?.dataset.drift ?? null,
      pass: cur.pass,
      page_index: cur.pageIndex,
      item_index: item,
      layout_id: cur.page?.layoutId ?? null,
    });
  };
  document.addEventListener("pointerdown", onDown, true);

  const onFs = () => {
    if (document.fullscreenElement) {
      warnEl.hidden = true;
      return;
    }
    logEvent({ type: "fullscreen_exit", pass: cur.pass, page_index: cur.pageIndex, segment: seg?.type ?? null });
    if (cur.rec) cur.rec.flags.fullscreen_exit = true;
    const back = UI.h("button", { class: "primary" }, "Return to fullscreen");
    back.addEventListener("click", () => document.documentElement.requestFullscreen().catch(() => {}));
    warnEl.replaceChildren(UI.h("div", { class: "box" }, UI.h("h2", {}, "Fullscreen ended"), UI.h("p", {}, "Please return to fullscreen to keep going."), back));
    warnEl.hidden = false;
  };
  const onVis = () => {
    logEvent({ type: "visibility", state: document.visibilityState, pass: cur.pass, page_index: cur.pageIndex, segment: seg?.type ?? null });
    if (document.visibilityState === "hidden" && cur.rec) markHidden(cur.rec);
  };
  document.addEventListener("fullscreenchange", onFs);
  document.addEventListener("visibilitychange", onVis);

  try {
    open("instructions");
    await UI.readyScreen(root, list.title, listInstructions(settings), "Start");
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch((e) => logEvent({ type: "fullscreen_failed", error: String(e?.name ?? e) }));
      await sleep(600);
    }

    const passes = settings.guided ? ["guided", "free"] : ["free"];
    for (const pass of passes) {
      cur.pass = pass;
      open("intro", null, pass);
      const intro = INTRO[pass === "free" && perPage(settings) ? "free_page" : pass];
      await UI.readyScreen(root, intro[0], intro.slice(1), "Continue");
      UI.show(root);
      const page = new ListPage({
        items: list.items,
        pass,
        pxPerCm0: S.geometry.css_px_per_cm,
        dpr0: S.geometry.device_pixel_ratio,
        opts: settings.layout,
        now,
        info: !!ctx.preview,
        onLayout: (l, reason) => {
          if (reason !== "initial") logEvent({ type: "layout_change", reason, pass, page_index: cur.pageIndex, layout_id: l.layout_id, viewport: l.viewport, dpr: l.dpr });
        },
        onBarMisfit: (bar) => logEvent({ type: "count_bar_misfit", pass, page_index: cur.pageIndex, box: bar.box, clear_px: bar.clear_px }),
        onScroll: (s) => {
          R.scroll_events.push({ ...s, t_ms: r3(s.t_ms) });
          if (cur.rec) cur.rec.flags.scrolled = true;
        },
      });
      cur.page = page;
      await page.mount();
      const P = { pass, onset_ms: now(), offset_ms: null, plan: page.plan, pages: [] };
      R.passes.push(P);
      if (page.plan.overflow) logEvent({ type: "list_overflow", pass, cols: page.plan.cols, rows: page.plan.rows });

      const n = page.plan.pages;
      for (let p = 0; p < n; p++) {
        const layouts = page.showPage(p);
        const rec = { page_index: p, item_indices: page.itemIdx.slice(), layouts, flags: {}, onset_ms: null, offset_ms: null, end_action: null, guided: null };
        P.pages.push(rec);
        cur.rec = rec;
        cur.pageIndex = p;

        open("drift_pre", p, pass);
        await page.showDot("pre");

        open("page", p, pass);
        page.setVisible(true);
        cur.visible = true;
        rec.onset_ms = now();
        if (pass === "guided") {
          await runGuided(page, rec, settings, now);
          rec.end_action = "auto";
        } else if (perPage(settings)) {
          const a = await page.countBar(rec.item_indices.length);
          rec.end_action = "count";
          rec.count = { ...pageCountRecord(list.items, p, rec.item_indices, a.count, a.t_ms, a.input), layout_id: a.layout_id };
        } else {
          const last = p === n - 1;
          rec.end_action = await page.button(last ? "Done" : "Next page", last ? "done" : "next");
        }
        rec.offset_ms = now();
        page.setHighlight(-1);
        page.setVisible(false);
        cur.visible = false;
      }
      open("drift_post", n - 1, pass);
      await page.showDot("post");
      close();
      P.offset_ms = now();
      page.destroy();
      cur.page = null;
      cur.rec = null;
      cur.pageIndex = null;
    }
    cur.pass = null;

    if (!perPage(settings)) {
      open("task");
      const shown = now();
      const count = await UI.taskScreen(root, list.task.prompt);
      R.task = { prompt: list.task.prompt, answer: list.task.answer, count, shown_ms: shown, t_ms: now() };
    }
    await sleep(200); // let one more gaze sample land
    open("finish");
  } finally {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("fullscreenchange", onFs);
    document.removeEventListener("visibilitychange", onVis);
    warnEl.hidden = true;
    cur.page?.destroy();
  }
  return R;
}

// Countdown, then a frame-driven highlight, itemMs per item. Times come from now(), never chained timers.
async function runGuided(page, rec, settings, now) {
  const secs = Math.max(1, Math.round(settings.countdown_ms / 1000));
  for (let s = secs; s >= 1; s--) {
    page.countdown(String(s));
    await sleep(settings.countdown_ms / secs);
  }
  page.countdown(null);
  const { sched, rec: g } = createItemRecord(rec.item_indices, settings.item_ms, now(), { item_ms: settings.item_ms, countdown_ms: settings.countdown_ms });
  g.interrupted = g.unusable = document.visibilityState === "hidden";
  rec.guided = g;
  let shown = -1;
  await new Promise((done) => {
    const tick = () => {
      const k = advanceGuided(g, sched, now());
      if (k !== shown) {
        page.setHighlight(k >= 0 ? rec.item_indices[k] : -1);
        shown = k;
      }
      if (g.done) done();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
