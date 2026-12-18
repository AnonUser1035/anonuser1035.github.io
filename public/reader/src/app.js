// Page flow: instructions, camera, geometry, calibration, validation, report, live dot, export.
// No mode: the start page (src/landing.js). ?mode=list runs the list flow (src/list/) after the report,
// ?mode=passage the passage reading flow.
import { newSessionId, LIST_INSTRUCTIONS, LIST_TIME_ESTIMATE } from "./onboarding.js";
import { Tracker } from "./tracker.js";
import { makeSample, parseBrowser, buildExport, exportFilename } from "./export.js";
import { LAYOUT_DEFAULTS } from "./reading/lines.js";
import { PACING_DEFAULTS } from "./reading/schedule.js";
import { buildReadingExport, buildCsv, csvFilename } from "./reading/export.js";
import { runReading } from "./reading/flow.js";
import { loadList, listSettings } from "./list/lists.js";
import { runList } from "./list/flow.js";
import { buildListExport, listFilename } from "./list/export.js";
import { analyzeSession, poolSessions } from "./list/analysis.js";
import { chartBlock, summaryLine } from "./list/results.js";
import { LANDING, landingLinks } from "./landing.js";
import { displayFacts, geometryChanges } from "./geometry.js";
import { DEFAULTS, shuffledGrid, shuffled, hashSeed, orderSeed, pointsToRepeat, chooseBest, enoughPoints } from "./calibrate.js";
import { usableFrames, ONSET_DROP_MS, BLINK_MAX, STEADY_FLOOR, MIN_RUN } from "./filter.js";
import { fitModel, predictFrame, LAMBDAS, SETS } from "./fit.js";
import { validationPoints, VALIDATION_FRACTIONS } from "./validate.js";
import { buildReport, summarizeFps, STOP_DEG } from "./report.js";
import { OneEuro } from "./oneeuro.js";
import * as UI from "./screens.js";

const params = new URLSearchParams(location.search);
const debug = params.has("debug");
const listMode = params.get("mode") === "list";
const passageMode = params.get("mode") === "passage";
const landing = !listMode && !passageMode;
// Dev only: no camera, no calibration, the list layout with a plan readout. Its file is marked preview.
const preview = listMode && params.get("preview") === "1";
const PREVIEW_PX_PER_CM = 400 / 8.56; // the card slider's start value
const num = (k, d) => (params.has(k) && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : d);
const cfg = { ...DEFAULTS, grid: num("grid", DEFAULTS.grid), inset: num("inset", DEFAULTS.inset), dot_ms: num("dot_ms", DEFAULTS.dot_ms) };
const ONE_EURO = { min_cutoff: 1.0, beta: 0.005, d_cutoff: 1.0 };
// Reading settings. Query overrides are for testing, the defaults are the spec's.
const READING = {
  layout: { ...LAYOUT_DEFAULTS, pitch_deg: num("pitch_deg", LAYOUT_DEFAULTS.pitch_deg), font_deg: num("font_deg", LAYOUT_DEFAULTS.font_deg) },
  pacing: {
    ...PACING_DEFAULTS,
    base_ms: num("base_ms", PACING_DEFAULTS.base_ms),
    per_char_ms: num("per_char_ms", PACING_DEFAULTS.per_char_ms),
    line_start_ms: num("line_start_ms", PACING_DEFAULTS.line_start_ms),
    countdown_ms: num("countdown_ms", PACING_DEFAULTS.countdown_ms),
  },
};

const root = document.getElementById("app");
const video = document.getElementById("cam");
const warnEl = document.getElementById("warn");
const dotEl = document.getElementById("dot");

const S = {
  id: newSessionId(),
  t0: performance.now(),
  startWall: new Date().toISOString(),
  endWall: null,
  geometry: null,
  settings: {
    ...cfg,
    onset_drop_ms: ONSET_DROP_MS,
    blink_max: BLINK_MAX,
    steady_floor: STEADY_FLOOR,
    min_run: MIN_RUN,
    lambda_grid: LAMBDAS,
    feature_sets: SETS,
    validation_fractions: VALIDATION_FRACTIONS,
    stop_deg: STOP_DEG,
    one_euro: ONE_EURO,
    camera_request: { width: 1280, height: 720, fps: 30 },
    order_seeds: [],
    reading: READING,
  },
  browser: parseBrowser(navigator.userAgent),
  delegate: null,
  video: null,
  samples: [],
  schedule: [],
  fits: [],
  validation: [],
  events: [],
  fpsTicks: [],
  model: null,
  target: null,
  attempt: 0,
  last: null,
  reading: null, // set when the reading flow ends
  listSpec: null, // { list, warnings } in list mode
  list: null, // set when the list flow ends
  downloaded: false,
  recalOffer: { shown: false, attempt: null, choice: null },
};
const now = () => performance.now() - S.t0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const logEvent = (e) => S.events.push({ t_ms: Math.round(now() * 1000) / 1000, ...e });

// Live dot, display only. The log keeps the raw model output.
const live = { on: false, fx: new OneEuro(ONE_EURO.min_cutoff, ONE_EURO.beta, ONE_EURO.d_cutoff), fy: new OneEuro(ONE_EURO.min_cutoff, ONE_EURO.beta, ONE_EURO.d_cutoff) };

function onFrame(frame) {
  let pred = null;
  if (S.model && frame.face) {
    const p = predictFrame(S.model, frame.features);
    if (p.every(Number.isFinite)) pred = p;
  }
  S.last = frame.features;
  S.samples.push(makeSample({ ...frame, target: S.target, pred }));
  if (live.on && pred) {
    const t = frame.t_ms / 1000;
    const x = Math.min(Math.max(live.fx.filter(pred[0], t), 0), innerWidth);
    const y = Math.min(Math.max(live.fy.filter(pred[1], t), 0), innerHeight);
    dotEl.style.transform = `translate(${x}px, ${y}px)`;
  }
}

function onStatus(status) {
  S.delegate = tracker.delegate;
  S.video = { width: status.video_w, height: status.video_h };
  S.fpsTicks.push({ t_ms: now(), proc_fps: status.proc_fps, cam_fps: status.cam_fps });
}

let tracker = new Tracker({ video, t0: S.t0, onFrame, onStatus });

// ---- interruption: zoom, resize, fullscreen exit, recalibrate request ----

let interrupted = false;
let recalResolve = null;
const watch = { active: false, base: null, reasons: new Set() };
const geomNow = () => ({ dpr: devicePixelRatio, w: innerWidth, h: innerHeight });

function startWatching() {
  watch.base = geomNow();
  watch.reasons = new Set();
  watch.active = true;
  interrupted = false;
}

function requestRecal() {
  interrupted = true;
  watch.active = false;
  watch.reasons = new Set();
  warnEl.hidden = true;
  recalResolve?.("recal");
}

const REASON_TEXT = {
  zoom: "The browser zoom changed.",
  resize: "The window size changed.",
  fullscreen_exit: "Fullscreen ended.",
};

function checkGeometry() {
  if (!watch.active) return;
  const cur = geomNow();
  const reasons = new Set(geometryChanges(watch.base, cur));
  if (!document.fullscreenElement) reasons.add("fullscreen_exit");
  for (const r of reasons) {
    if (watch.reasons.has(r)) continue;
    if (r === "zoom") logEvent({ type: "zoom", dpr_from: watch.base.dpr, dpr_to: cur.dpr });
    else if (r === "resize") logEvent({ type: "resize", from: [watch.base.w, watch.base.h], to: [cur.w, cur.h] });
    else logEvent({ type: "fullscreen_exit" });
  }
  watch.reasons = reasons;
  if (!reasons.size) {
    warnEl.hidden = true;
    return;
  }
  interrupted = true;
  const back = UI.h("button", { class: "primary" }, "Return to fullscreen");
  back.addEventListener("click", () => document.documentElement.requestFullscreen().catch(() => {}));
  const recal = UI.h("button", {}, "Recalibrate");
  recal.addEventListener("click", requestRecal);
  warnEl.replaceChildren(
    UI.h(
      "div",
      { class: "box" },
      UI.h("h2", {}, "Gaze accuracy no longer holds"),
      UI.h("p", {}, [...reasons].map((r) => REASON_TEXT[r]).join(" ")),
      UI.h("p", {}, "The calibration was made for the earlier screen setup. Recalibrate to continue."),
      reasons.has("fullscreen_exit") ? back : null,
      recal,
    ),
  );
  warnEl.hidden = false;
}

addEventListener("resize", checkGeometry);
document.addEventListener("fullscreenchange", checkGeometry);
setInterval(checkGeometry, 500);

// ---- dots ----

let stage = null;

function showStage() {
  stage = UI.h("div", { id: "stage" });
  document.body.append(stage);
  root.replaceChildren();
  // Hide the preview during calibration and validation so it never covers a dot (tracking continues).
  video.className = "cam-off";
}

function hideStage() {
  stage?.remove();
  stage = null;
}

// Shows each point for dot_ms. Returns [{ point, index, position, usable, frames }].
async function runDots(points, role, attempt, repeat) {
  const results = [];
  for (const p of points) {
    if (interrupted) throw new Error("interrupted");
    const index = S.schedule.length;
    const entry = { index, role, attempt, point: p.point, repeat, position: [p.x, p.y], onset: now(), offset: null };
    S.schedule.push(entry);
    S.target = index;
    const el = UI.h("div", { class: "target" });
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.animationDuration = `${cfg.dot_ms}ms`;
    stage.replaceChildren(el);
    while (now() - entry.onset < cfg.dot_ms) {
      if (interrupted) break;
      await sleep(20);
    }
    entry.offset = now();
    S.target = null;
    stage.replaceChildren();
    if (interrupted) throw new Error("interrupted");
    const samples = S.samples.filter((s) => s.target === index);
    const frames = usableFrames(samples, entry.onset, ONSET_DROP_MS);
    results.push({ point: p.point, index, position: [p.x, p.y], usable: frames.length, frames });
  }
  return results;
}

// First pass, then one repeat of short points. Returns { included, excluded }.
async function runPass(points, role, attempt) {
  const first = await runDots(points, role, attempt, false);
  const again = new Set(pointsToRepeat(first, cfg.min_usable));
  const second = again.size ? await runDots(points.filter((p) => again.has(p.point)), role, attempt, true) : [];
  return chooseBest([...first, ...second], cfg.min_usable);
}

// ---- one attempt ----

// Returns { report, fit, excluded, validationExcluded } or { failed: text }. Throws "interrupted".
async function runAttempt() {
  S.attempt++;
  const attempt = S.attempt;
  S.model = null;
  live.on = false;
  dotEl.hidden = true;
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen().catch((e) => logEvent({ type: "fullscreen_failed", error: String(e?.name ?? e) }));
  }
  await sleep(600); // let the fullscreen resize settle before the baseline
  startWatching();
  const W = innerWidth;
  const H = innerHeight;
  showStage();
  try {
    S.settings.order_seeds.push({ attempt, role: "calibration", seed: orderSeed(S.id, attempt), viewport: [W, H] });
    const order = shuffledGrid(W, H, S.id, attempt, cfg.grid, cfg.inset);
    const cal = await runPass(order, "calibration", attempt);
    if (!enoughPoints(cal.included, cfg.min_points)) {
      hideStage();
      return { failed: `Only ${cal.included.length} of ${order.length} points had steady frames (at least ${cfg.min_points} are needed).` };
    }
    const fit = fitModel(
      cal.included.map((r) => ({ point: r.point, target: r.position, frames: r.frames.map((s) => s.features) })),
      { minPoints: cfg.min_points },
    );
    const excluded = cal.excluded.map((e) => ({ point: e.point, usable: e.usable }));
    S.fits.push({
      attempt,
      ...fit,
      excluded_points: excluded,
      usable_frames_per_point: cal.included.map((r) => ({ point: r.point, schedule_index: r.index, usable: r.usable })),
    });
    S.model = fit;

    const vseed = hashSeed(`${S.id}:${attempt}:validation`);
    S.settings.order_seeds.push({ attempt, role: "validation", seed: vseed, viewport: [W, H] });
    const vpts = shuffled(validationPoints(W, H), vseed);
    const val = await runPass(vpts, "validation", attempt);
    hideStage();
    const frames = val.included.flatMap((r) =>
      r.frames.filter((s) => s.pred).map((s) => ({ point: r.point, target: r.position, pred: s.pred, head_tz: s.features.head_tz })),
    );
    if (!frames.length) return { failed: "No steady frames during validation." };
    const fps = summarizeFps(S.fpsTicks, S.samples.map((s) => s.frame).filter((f) => f != null));
    const report = buildReport(frames, S.geometry.css_px_per_cm, fps);
    S.validation.push({ attempt, ...report, excluded_points: val.excluded.map((e) => ({ point: e.point, usable: e.usable })) });
    return { report, fit, excluded, validationExcluded: val.excluded, attempt };
  } finally {
    hideStage();
  }
}

// ---- export ----

function sessionExport() {
  S.endWall = new Date().toISOString();
  const base = buildExport({ ...S, fps: summarizeFps(S.fpsTicks, S.samples.map((s) => s.frame).filter((f) => f != null)) });
  if (S.list) return buildListExport(base, S.list, now());
  return S.reading ? buildReadingExport(base, S.reading, now()) : base;
}

function saveFile(data, type, name) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = UI.h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function download() {
  const name = S.list ? listFilename(S.list.list.list_id, S.id, "json", preview) : exportFilename(S.id);
  saveFile(JSON.stringify(sessionExport()), "application/json", name);
  S.downloaded = true;
}

function downloadCsv() {
  const name = S.list ? listFilename(S.list.list.list_id, S.id, "csv", preview) : csvFilename(S.id);
  saveFile(buildCsv(sessionExport()), "text/csv", name);
}

// Nothing leaves the browser, so closing the tab before the download loses the session.
addEventListener("beforeunload", (e) => {
  if ((S.reading || S.list) && !S.downloaded) {
    e.preventDefault();
    e.returnValue = "";
  }
});

// Reading flow, then the finish screen until the page is closed.
async function readingSession() {
  watch.active = false;
  warnEl.hidden = true;
  live.on = false;
  dotEl.hidden = true;
  video.className = "cam-off";
  S.target = null;
  S.reading = await runReading({ S, now, logEvent, root, UI, warnEl, settings: READING, recalibration_offer: S.recalOffer });
  const summary = () => {
    const e = sessionExport();
    return { pages: e.reading.pages.length, clicks: e.reading.clicks.length, samples: e.reading.sample_range?.count ?? 0 };
  };
  const choose = (c) => (c === "json" ? download() : downloadCsv());
  UI.finishScreen(root, summary(), choose);
  window.__finished = true;
}

// List flow, then the finish screen until the page is closed.
async function listSession() {
  watch.active = false;
  warnEl.hidden = true;
  live.on = false;
  dotEl.hidden = true;
  video.className = "cam-off";
  S.target = null;
  S.list = await runList({
    S, now, logEvent, root, UI, warnEl,
    list: S.listSpec.list,
    warnings: S.listSpec.warnings,
    settings: S.settings.list,
    recalibration_offer: S.recalOffer,
    preview,
  });
  const e = sessionExport();
  const summary = { pages: e.list.passes.reduce((n, p) => n + p.pages.length, 0), clicks: e.list.clicks.length, samples: e.list.sample_range?.count ?? 0 };
  // Results of this session, computed here in the browser. A failure keeps the downloads.
  let results;
  try {
    const pooled = poolSessions([analyzeSession(e)]);
    const block = chartBlock(pooled, saveFile, UI.h);
    const acc = pooled.sessions[0].guided_accuracy;
    results = { ...block, line: `${summaryLine(pooled)}. Guided-pass accuracy ${Math.round(acc.pct)}% (chance ${Math.round(acc.chance_pct)}%).` };
    window.__results = pooled;
  } catch (err) {
    results = {
      error: preview
        ? "Preview runs record no gaze, so there is no results chart. The file below has the layout and clicks only."
        : `The results chart could not be made for this session: ${err.message}. The session file is still complete; download it below.`,
    };
  }
  UI.finishScreen(root, summary, (c) => (c === "json" ? download() : downloadCsv()), results);
  window.__finished = true;
}

// List mode entry: the list from ?list=, or the picker. Returns { list, warnings } or null (stopped or navigating).
async function chooseList() {
  const id = params.get("list");
  if (!id) {
    let entries = [];
    try {
      const res = await fetch(new URL("../lists/index.json", import.meta.url));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      entries = (await res.json()).lists ?? [];
    } catch (e) {
      UI.stopScreen(root, "No list index", `lists/index.json could not be read (${e.message}). Run node tools/make-list-index.js in the reader folder.`);
      return null;
    }
    const chosen = await UI.listPickerScreen(root, entries);
    const next = new URLSearchParams(location.search);
    next.set("list", chosen);
    location.search = next.toString();
    return null;
  }
  try {
    return await loadList(id, fetch, new URL("../", import.meta.url));
  } catch (e) {
    UI.stopScreen(root, "This list cannot be used", e.message, "Choose another list", "?mode=list");
    return null;
  }
}

// ---- main flow ----

async function startCamera() {
  for (;;) {
    UI.loadingScreen(root, "Starting camera...");
    try {
      await tracker.start();
      return;
    } catch (err) {
      tracker.stop();
      tracker = new Tracker({ video, t0: S.t0, onFrame, onStatus });
      await UI.cameraDeniedScreen(root, err);
    }
  }
}

async function main() {
  if (landing) {
    document.title = LANDING.title;
    UI.landingScreen(root, LANDING, landingLinks());
    return;
  }
  if (debug) window.__reader = { S, onFrame, get tracker() { return tracker; } };
  if (listMode) {
    S.listSpec = await chooseList();
    if (!S.listSpec) return;
    S.settings.list = { list_id: S.listSpec.list.list_id, ...listSettings((k) => params.get(k), S.listSpec.list) };
    if (S.listSpec.warnings.length) console.warn("List warnings:", S.listSpec.warnings);
    if (preview) {
      if (debug) window.__reader = { S };
      S.geometry = displayFacts("preview", Number(params.get("pxcm")) > 0 ? Number(params.get("pxcm")) : PREVIEW_PX_PER_CM, window, screen, now());
      await listSession();
      return;
    }
  }
  if (listMode) await UI.instructionsScreen(root, LIST_INSTRUCTIONS, LIST_TIME_ESTIMATE);
  else await UI.instructionsScreen(root);
  await startCamera();
  await UI.trackingCheckScreen(root, video, () => tracker.status, () => S.last, debug);
  video.className = "cam-off";
  const g = await UI.geometryScreen(root);
  S.geometry = displayFacts(g.method, g.pxPerCm, window, screen, now());

  let title = "Calibration";
  for (;;) {
    video.className = "";
    await UI.readyScreen(
      root,
      title,
      [
        "The page goes full screen and stays that way until you finish.",
        "Look at each yellow dot until it disappears. First 9 dots, then 5 more.",
        "Keep your head still and do not change the browser zoom.",
      ],
      "Start",
    );
    let out;
    try {
      out = await runAttempt();
    } catch (e) {
      if (e.message !== "interrupted") throw e;
      title = "Calibration was interrupted";
      continue;
    }
    if (out.failed) {
      title = "Try again";
      await UI.messageScreen(root, "Not enough steady data", `${out.failed} Check the lighting and keep your face in view.`, "Recalibrate");
      continue;
    }
    let view = "report";
    const recalP = new Promise((r) => (recalResolve = r));
    for (;;) {
      const label = listMode ? "Continue to the list" : "Continue to reading";
      const act = await Promise.race([view === "report" ? UI.reportScreen(root, out, label) : UI.liveScreen(root, label), recalP]);
      if (act === "recal") break;
      if (act === "read") {
        const flagged = out.report.flag.too_inaccurate;
        if (flagged && !S.recalOffer.shown) {
          const choice = await UI.recalOfferScreen(root);
          S.recalOffer = { shown: true, attempt: out.attempt, choice: choice === "recal" ? "recalibrate" : "continue_anyway" };
          if (choice === "recal") break;
        }
        if (listMode) await listSession();
        else await readingSession();
        return;
      }
      if (act === "download") download();
      else if (act === "live") {
        view = "live";
        live.fx.reset();
        live.fy.reset();
        live.on = true;
        dotEl.hidden = false;
        dotEl.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`;
        video.className = "cam-off";
      } else if (act === "report") {
        view = "report";
        live.on = false;
        dotEl.hidden = true;
      }
    }
    live.on = false;
    dotEl.hidden = true;
    title = "Recalibrate";
  }
}

main().catch((err) => {
  console.error(err);
  root.replaceChildren(UI.h("h1", {}, "Something went wrong"), UI.h("p", {}, String(err?.message ?? err)));
});
