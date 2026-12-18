// Reading flow: instructions, then per page intro, pre dot, page, post dot. Returns the reading record.
import { ReadingPage } from "./page.js";
import { pickPassages } from "./passages.js";
import { buildSchedule, createGuidedRecord, advanceGuided, markHidden } from "./schedule.js";
import { lookupWord } from "./clicks.js";

export const MODES = ["guided", "free"];

export const READING_INSTRUCTIONS = [
  "Sit at arm's length and keep your head still. Move only your eyes.",
  "You will read two short passages. The first is guided: a yellow highlight moves through the words, follow it. The second is free: read at your own pace and press Done when you finish.",
  "Before and after each passage a yellow dot appears. Look at the dot and click it while you look at it.",
  "Do not change the browser zoom and stay in fullscreen.",
];

const INTRO = {
  guided: ["Guided reading", "A yellow highlight will move through the words. Follow it with your eyes, at its pace. A countdown comes first."],
  free: ["Free reading", "Read the passage at your own pace, as you normally would. Press Done at the bottom right when you finish."],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (v) => Math.round(v * 1000) / 1000;

// ctx: { S, now, logEvent, root, UI, warnEl, settings: { layout, pacing }, recalibration_offer }
export async function runReading(ctx) {
  const { S, now, logEvent, root, UI, warnEl, settings } = ctx;
  const R = {
    pages: [],
    clicks: [],
    scroll_events: [],
    timeline: [],
    modes_planned: MODES.slice(),
    pacing: settings.pacing,
    attempt_used: S.attempt,
    recalibration_offer: ctx.recalibration_offer,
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
  const cur = { pageIndex: null, rec: null, page: null, textVisible: false };

  // Every click from here to the end of the flow. Clicks are known targets, never reading events.
  const onDown = (e) => {
    const dot = e.target.closest?.(".drift");
    const word = cur.page && cur.textVisible ? lookupWord([e.clientX, e.clientY], cur.page.boxes) : null;
    R.clicks.push({
      t_ms: r3((e.timeStamp || performance.now()) - S.t0),
      x: Math.round(e.clientX * 100) / 100,
      y: Math.round(e.clientY * 100) / 100,
      kind: dot ? "drift" : "other",
      drift: dot?.dataset.drift ?? null,
      page_index: cur.pageIndex,
      word_index: word,
      layout_id: cur.page?.layoutId ?? null,
    });
  };
  document.addEventListener("pointerdown", onDown, true);

  const onFs = () => {
    if (document.fullscreenElement) {
      warnEl.hidden = true;
      return;
    }
    logEvent({ type: "fullscreen_exit", page_index: cur.pageIndex, segment: seg?.type ?? null });
    if (cur.rec) cur.rec.flags.fullscreen_exit = true;
    const back = UI.h("button", { class: "primary" }, "Return to fullscreen");
    back.addEventListener("click", () => document.documentElement.requestFullscreen().catch(() => {}));
    warnEl.replaceChildren(UI.h("div", { class: "box" }, UI.h("h2", {}, "Fullscreen ended"), UI.h("p", {}, "Please return to fullscreen to keep reading."), back));
    warnEl.hidden = false;
  };
  const onVis = () => {
    logEvent({ type: "visibility", state: document.visibilityState, page_index: cur.pageIndex, segment: seg?.type ?? null });
    if (document.visibilityState === "hidden" && cur.rec) markHidden(cur.rec);
  };
  document.addEventListener("fullscreenchange", onFs);
  document.addEventListener("visibilitychange", onVis);

  try {
    // Instructions. The Start click is a user gesture, so fullscreen can be restored here.
    open("instructions");
    await UI.readyScreen(root, "Reading", ctx.instructionLines ?? READING_INSTRUCTIONS, "Start");
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch((e) => logEvent({ type: "fullscreen_failed", error: String(e?.name ?? e) }));
      await sleep(600);
    }

    const ids = pickPassages(S.id);
    for (let i = 0; i < MODES.length; i++) {
      const mode = MODES[i];
      const passage = await (await fetch(new URL(`../../passages/${ids[i]}.json`, import.meta.url))).json();
      cur.pageIndex = i;
      open("intro", i, mode);
      await UI.readyScreen(root, INTRO[mode][0], [INTRO[mode][1]], "Continue");
      UI.show(root);

      const rec = { page_index: i, mode, passage_id: passage.id, passage_title: passage.title, layouts: [], flags: {}, onset_ms: null, offset_ms: null, guided: null };
      R.pages.push(rec);
      cur.rec = rec;
      const page = new ReadingPage({
        text: passage.pages[0],
        pageIndex: i,
        pxPerCm0: S.geometry.css_px_per_cm,
        dpr0: S.geometry.device_pixel_ratio,
        opts: settings.layout,
        now,
        onLayout: (l, reason) => {
          if (reason !== "initial") logEvent({ type: "layout_change", reason, page_index: i, layout_id: l.layout_id, viewport: l.viewport, dpr: l.dpr });
        },
        onScroll: (s) => {
          R.scroll_events.push({ ...s, t_ms: r3(s.t_ms) });
          rec.flags.scrolled = true;
        },
      });
      rec.layouts = page.layouts;
      cur.page = page;
      await page.mount();

      open("drift_pre", i, mode);
      await page.showDot("pre");

      open("page", i, mode);
      page.setTextVisible(true);
      cur.textVisible = true;
      rec.onset_ms = now();
      if (mode === "guided") await runGuided(page, rec, settings.pacing, now);
      else await new Promise((done) => page.addDone("Done", done));
      rec.offset_ms = now();
      page.setHighlight(-1);
      page.setTextVisible(false);
      cur.textVisible = false;

      open("drift_post", i, mode);
      await page.showDot("post");
      close();
      page.destroy();
      cur.page = null;
      cur.rec = null;
    }
    cur.pageIndex = null;
    await sleep(200); // let one more gaze sample land after the last click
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

// Countdown, then a frame-driven highlight. Times come from now(), never from chained timers.
async function runGuided(page, rec, pacing, now) {
  const secs = Math.max(1, Math.round(pacing.countdown_ms / 1000));
  for (let s = secs; s >= 1; s--) {
    page.countdown(String(s));
    await sleep(pacing.countdown_ms / secs);
  }
  page.countdown(null);
  // Lines come from the first box set, so the schedule is fixed for the page.
  const sched = buildSchedule(rec.layouts[0].words, pacing);
  const g = createGuidedRecord(sched, now(), pacing);
  // Still hidden when the highlight starts (hidden during the countdown): the truth is spoiled.
  g.interrupted = g.unusable = document.visibilityState === "hidden";
  rec.guided = g;
  let shown = -1;
  await new Promise((done) => {
    const tick = () => {
      const idx = advanceGuided(g, sched, now());
      if (idx !== shown) {
        page.setHighlight(idx);
        shown = idx;
      }
      if (g.done) done();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
