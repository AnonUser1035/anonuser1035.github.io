// List part of the session file. Pure: no DOM. Numbers and text only.
import { resolveClick } from "../reading/clicks.js";
import { errorSummary, sampleRange, PAINT_NOTE } from "../reading/export.js";
import { COUNT_PROMPT } from "./count.js";

export const LIST_SCHEMA_VERSION = 3;

const r = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const t3 = (v) => (v == null ? null : r(v, 3));
const pt = (a) => (a ? a.map((v) => r(v)) : null);

export function roundPlan(p) {
  if (!p) return null;
  return {
    ...p,
    px_per_cm: r(p.px_per_cm, 4),
    px_per_deg: r(p.px_per_deg, 4),
    font_px: r(p.font_px),
    col_px: r(p.col_px),
    row_px: r(p.row_px),
    margin_px: r(p.margin_px),
    item_w_px: r(p.item_w_px),
    item_h_px: r(p.item_h_px),
    origin: pt(p.origin),
  };
}

function roundCountBar(b) {
  return {
    ...b,
    box: pt(b.box),
    prompt_box: pt(b.prompt_box),
    buttons: b.buttons.map((x) => ({ value: x.value, box: pt(x.box) })),
    clear_px: r(b.clear_px),
  };
}

export function roundListLayout(l) {
  return {
    ...l,
    ...(l.count_bar ? { count_bar: roundCountBar(l.count_bar) } : {}),
    t_ms: t3(l.t_ms),
    px_per_cm: r(l.px_per_cm, 4),
    px_per_deg: r(l.px_per_deg, 4),
    font_px: r(l.font_px),
    col_px: r(l.col_px),
    row_px: r(l.row_px),
    margin_px: r(l.margin_px),
    origin: pt(l.origin),
    items: l.items.map((it) => ({ ...it, center: pt(it.center), box: pt(it.box) })),
  };
}

function roundGuided(g) {
  if (!g) return null;
  return {
    pacing: g.pacing,
    highlight_start_ms: t3(g.highlight_start_ms),
    items: g.words.map((w) => ({
      index: w.index,
      item_index: w.item_index,
      planned_onset: t3(w.planned_onset),
      planned_offset: t3(w.planned_offset),
      actual_onset: t3(w.actual_onset),
      actual_offset: t3(w.actual_offset),
    })),
    interrupted: !!g.interrupted,
    unusable: !!g.unusable,
    note: PAINT_NOTE,
  };
}

function roundCount(c) {
  return { page_index: c.page_index, item_indices: c.item_indices, count: c.count, answer: c.answer, difference: c.difference, t_ms: t3(c.t_ms), input: c.input, layout_id: c.layout_id ?? null };
}

function closeTimeline(timeline, endMs) {
  return timeline.map((s) => ({ ...s, onset_ms: t3(s.onset_ms), offset_ms: t3(s.offset_ms ?? endMs) })).sort((a, b) => a.onset_ms - b.onset_ms);
}

// base: the base session object (not changed). run: see flow.js.
// Returns a copy with schema_version 3, metadata.list and a top-level `list`.
export function buildListExport(base, run, endMs = null) {
  const list = run.list;
  const end = endMs ?? Math.max(0, ...run.timeline.map((s) => s.offset_ms ?? s.onset_ms));
  const timeline = closeTimeline(run.timeline, end);
  const passes = run.passes.map((p) => ({
    pass: p.pass,
    onset_ms: t3(p.onset_ms),
    offset_ms: t3(p.offset_ms),
    plan: roundPlan(p.plan),
    pages: p.pages.map((pg) => ({
      page_index: pg.page_index,
      item_indices: pg.item_indices,
      onset_ms: t3(pg.onset_ms),
      offset_ms: t3(pg.offset_ms),
      end_action: pg.end_action ?? null,
      layout_changed: pg.layouts.length > 1,
      flags: { fullscreen_exit: !!pg.flags?.fullscreen_exit, scrolled: !!pg.flags?.scrolled, tab_hidden: !!pg.flags?.tab_hidden },
      layouts: pg.layouts.map(roundListLayout),
      guided: p.pass === "guided" ? roundGuided(pg.guided) : null,
      ...(pg.count ? { count: roundCount(pg.count) } : {}),
    })),
  }));

  // Every box an item had, per pass, page and layout.
  const boxes = list.items.map(() => []);
  for (const p of passes)
    for (const pg of p.pages)
      for (const l of pg.layouts)
        for (const it of l.items) boxes[it.item_index]?.push({ pass: p.pass, page_index: pg.page_index, layout_id: l.layout_id, reason: l.reason, slot: it.slot, row: it.row, col: it.col, center: it.center, box: it.box });
  const items = list.items.map((it, i) => ({ ...it, item_index: i, boxes: boxes[i] }));

  const guided_truth = [];
  for (const p of passes.filter((x) => x.pass === "guided"))
    for (const pg of p.pages)
      for (const g of pg.guided?.items ?? []) {
        const it = list.items[g.item_index];
        guided_truth.push({ item_index: g.item_index, item_id: it?.item_id ?? null, condition: it?.condition ?? null, page_index: pg.page_index, planned_onset: g.planned_onset, planned_offset: g.planned_offset, actual_onset: g.actual_onset, actual_offset: g.actual_offset, unusable: pg.guided.unusable });
      }

  const free = passes.find((x) => x.pass === "free");
  const countMode = run.settings?.count ?? "list"; // files from before the count setting asked once at the end
  // With count=page each free page also has its answer and the count bar (box per layout, to drop gaze on it).
  const free_pages = free
    ? free.pages.map((pg) => {
        const out = { page_index: pg.page_index, item_indices: pg.item_indices, onset_ms: pg.onset_ms, offset_ms: pg.offset_ms, end_action: pg.end_action };
        if (countMode !== "page") return out;
        const c = pg.count ?? null;
        return {
          ...out,
          count: c?.count ?? null,
          answer: c?.answer ?? null,
          difference: c?.difference ?? null,
          t_ms: c?.t_ms ?? null,
          input: c?.input ?? null,
          count_bar: pg.layouts.filter((l) => l.count_bar).map((l) => ({ layout_id: l.layout_id, box: l.count_bar.box, fits: l.count_bar.fits })),
        };
      })
    : [];

  let task_response = null;
  if (countMode === "page") {
    const per_page = (free?.pages ?? []).filter((pg) => pg.count).map((pg) => pg.count); // already rounded
    const sum = (k) => per_page.reduce((n, c) => n + c[k], 0);
    const complete = !!free && per_page.length === free.pages.length;
    task_response = {
      mode: "page",
      prompt: COUNT_PROMPT,
      per_page,
      total_count: complete ? sum("count") : null,
      total_answer: complete ? sum("answer") : null,
      total_difference: complete ? sum("count") - sum("answer") : null,
      list_answer: list.task?.answer ?? null,
    };
  } else {
    const task = run.task;
    task_response = task
      ? { prompt: task.prompt, count: task.count, answer: task.answer, difference: Number.isInteger(task.count) ? task.count - task.answer : null, correct: task.count === task.answer, shown_ms: t3(task.shown_ms), t_ms: t3(task.t_ms) }
      : null;
  }

  const validation = base.validation.find((v) => v.attempt === run.attempt_used) ?? base.validation[base.validation.length - 1] ?? null;
  const summary = errorSummary(validation);
  const plan = passes[0]?.plan ?? null;
  const layout = plan
    ? {
        font_deg: plan.font_deg, font_px: plan.font_px,
        col_deg: plan.col_deg, col_px: plan.col_px,
        row_deg: plan.row_deg, row_px: plan.row_px,
        margin_deg: plan.margin_deg, margin_px: plan.margin_px,
        px_per_deg: plan.px_per_deg, px_per_cm: plan.px_per_cm,
        distance_cm: plan.distance_cm, distance_assumed: true,
        cols: plan.cols, rows: plan.rows, per_page: plan.per_page, pages: plan.pages,
        viewport: plan.viewport, overflow: plan.overflow,
      }
    : null;

  return {
    ...base,
    schema_version: LIST_SCHEMA_VERSION,
    metadata: {
      ...base.metadata,
      list: {
        list_id: list.list_id,
        title: list.title,
        kind: list.kind,
        block: list.block,
        repetition: list.repetition,
        seed: list.seed,
        list_schema: list.schema,
        task: list.task,
        n_items: list.items.length,
        warnings: run.warnings ?? [],
        passes: passes.map((p) => p.pass),
        settings: { ...run.settings, count: countMode },
        layout,
        head_distance_cm: summary?.head_distance_cm ?? null,
        error_summary: summary,
        attempt_used: run.attempt_used ?? null,
        validation_flagged: summary?.flagged ?? null,
        recalibration_offer: run.recalibration_offer ?? { shown: false, choice: null },
        preview: !!run.preview,
      },
    },
    list: {
      passes,
      items,
      guided_truth,
      free_pages,
      task_response,
      clicks: run.clicks.map((c) => resolveClick(c, base.samples)),
      scroll_events: run.scroll_events ?? [],
      timeline,
      sample_range: sampleRange(base.samples, timeline),
    },
  };
}

// reader-list-<list_id>-<8 chars>.json; preview files say so.
export function listFilename(listId, sessionId, ext = "json", preview = false) {
  return `reader-list-${preview ? "preview-" : ""}${listId}-${sessionId.slice(0, 8)}.${ext}`;
}

// The true item at time t in a list export (guided pass), or null.
export function trueItemAt(exported, t) {
  const hits = exported.list.guided_truth.filter((g) => g.actual_onset != null && g.actual_offset != null && g.actual_onset <= t && t < g.actual_offset);
  return hits.length === 1 ? hits[0].item_index : null;
}
