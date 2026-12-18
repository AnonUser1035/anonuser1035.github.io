// Reading part of the session file. Pure: no DOM. Numbers and text only.
import { resolveClick } from "./clicks.js";

export const READING_SCHEMA_VERSION = 2;
export const LAYOUT_DISTANCE_CM = 60;
export const PAINT_NOTE = "Actual highlight times are taken in the frame that changed the highlight. Paint adds up to one frame (about 17 ms).";

const r = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

export function roundLayout(l) {
  return {
    ...l,
    t_ms: r(l.t_ms, 3),
    px_per_cm: r(l.px_per_cm, 4),
    px_per_deg: r(l.px_per_deg, 4),
    font_px: r(l.font_px),
    pitch_deg: r(l.pitch_deg, 3),
    pitch_px: r(l.pitch_px),
    text_width_px: r(l.text_width_px),
    words: l.words.map((w) => ({ ...w, box: w.box.map((v) => r(v)) })),
  };
}

function roundGuided(g) {
  if (!g) return null;
  const t = (v) => (v == null ? null : r(v, 3));
  return {
    pacing: g.pacing,
    highlight_start_ms: t(g.highlight_start_ms),
    words: g.words.map((w) => ({ index: w.index, planned_onset: t(w.planned_onset), planned_offset: t(w.planned_offset), actual_onset: t(w.actual_onset), actual_offset: t(w.actual_offset) })),
    interrupted: !!g.interrupted,
    unusable: !!g.unusable,
    note: PAINT_NOTE,
  };
}

// Calibration and validation error summary for one validation entry.
export function errorSummary(v) {
  if (!v) return null;
  const d60 = v.deg_at_60cm;
  const dz = v.deg_at_head_z;
  return {
    attempt: v.attempt,
    median_px: r(v.median_px),
    mean_px: r(v.mean_px),
    p90_px: r(v.p90_px),
    median_deg_60cm: r(d60?.median_deg, 3),
    mean_deg_60cm: r(d60?.mean_deg, 3),
    median_deg_head: r(dz?.median_deg, 3),
    mean_deg_head: r(dz?.mean_deg, 3),
    head_distance_cm: r(v.median_head_z_cm, 1),
    flagged: !!v.flag?.too_inaccurate,
  };
}

// Reading-period samples: from the sample at or just before the first pre dot to the sample at
// or just after the last post dot. Returns { first_index, last_index, count, ... } or null.
export function sampleRange(samples, timeline) {
  const pre = timeline.filter((s) => s.type === "drift_pre");
  const post = timeline.filter((s) => s.type === "drift_post");
  if (!pre.length || !post.length || !samples.length) return null;
  const t0 = Math.min(...pre.map((s) => s.onset_ms));
  const t1 = Math.max(...post.map((s) => s.offset_ms));
  let first = 0;
  while (first + 1 < samples.length && samples[first + 1].t_ms <= t0) first++;
  let last = samples.length - 1;
  while (last > 0 && samples[last - 1].t_ms >= t1) last--;
  if (last < first) return null;
  return { first_index: first, last_index: last, count: last - first + 1, t_start_ms: r(t0, 3), t_end_ms: r(t1, 3) };
}

function closeTimeline(timeline, endMs) {
  const tl = timeline
    .map((s) => ({ ...s, onset_ms: r(s.onset_ms, 3), offset_ms: r(s.offset_ms ?? endMs, 3) }))
    .sort((a, b) => a.onset_ms - b.onset_ms);
  return tl;
}

// base: the base session object (not changed). reading: see flow.js.
// Returns a copy with schema_version 2, extended metadata and a top-level `reading`.
export function buildReadingExport(base, reading, endMs = null) {
  const timeline = closeTimeline(reading.timeline, endMs ?? Math.max(0, ...reading.timeline.map((s) => s.offset_ms ?? s.onset_ms)));
  const pages = reading.pages.map((p) => ({
    page_index: p.page_index,
    mode: p.mode,
    passage_id: p.passage_id,
    passage_title: p.passage_title ?? null,
    onset_ms: r(p.onset_ms, 3),
    offset_ms: r(p.offset_ms, 3),
    layout_changed: p.layouts.length > 1,
    flags: { fullscreen_exit: !!p.flags?.fullscreen_exit, scrolled: !!p.flags?.scrolled, tab_hidden: !!p.flags?.tab_hidden },
    layouts: p.layouts.map(roundLayout),
    guided: p.mode === "guided" ? roundGuided(p.guided) : null,
  }));
  const validation = base.validation.find((v) => v.attempt === reading.attempt_used) ?? base.validation[base.validation.length - 1] ?? null;
  const summary = errorSummary(validation);
  const first = pages[0]?.layouts[0];
  const layout = first
    ? {
        font_deg: first.font_deg,
        font_px: first.font_px,
        pitch_deg_configured: first.pitch_deg_configured,
        pitch_deg: first.pitch_deg,
        pitch_px: first.pitch_px,
        pitch_reduced: first.pitch_reduced,
        px_per_deg: first.px_per_deg,
        lines: first.lines,
      }
    : null;
  const clicks = reading.clicks.map((c) => resolveClick(c, base.samples));
  return {
    ...base,
    schema_version: READING_SCHEMA_VERSION,
    metadata: {
      ...base.metadata,
      reading: {
        modes: pages.map((p) => p.mode),
        modes_planned: reading.modes_planned,
        passage_ids: pages.map((p) => p.passage_id),
        layout_distance_cm: LAYOUT_DISTANCE_CM,
        layout_distance_assumed: true,
        head_distance_cm: summary?.head_distance_cm ?? null,
        layout,
        pacing: reading.pacing,
        error_summary: summary,
        attempt_used: reading.attempt_used,
        validation_flagged: summary?.flagged ?? null,
        recalibration_offer: reading.recalibration_offer ?? { shown: false, choice: null },
      },
    },
    reading: {
      pages,
      clicks,
      scroll_events: reading.scroll_events,
      timeline,
      sample_range: sampleRange(base.samples, timeline),
    },
  };
}

// CSV of the reading-period samples: one row per sample.
export const CSV_HEADER = "t_ms,page_index,mode,segment_type,face,pred_x,pred_y";

// Works for passage files (`reading`) and list files (`list`, where mode is the pass).
export function buildCsv(exported) {
  const sec = exported.reading ?? exported.list;
  const range = sec?.sample_range;
  const rows = [CSV_HEADER];
  if (!range) return rows.join("\n") + "\n";
  const tl = sec.timeline;
  for (let i = range.first_index; i <= range.last_index; i++) {
    const s = exported.samples[i];
    const seg = tl.find((g) => s.t_ms >= g.onset_ms && s.t_ms < g.offset_ms);
    rows.push([s.t_ms, seg?.page_index ?? "", seg?.mode ?? "", seg?.type ?? "", s.face ? 1 : 0, s.pred?.[0] ?? "", s.pred?.[1] ?? ""].join(","));
  }
  return rows.join("\n") + "\n";
}

export function csvFilename(id) {
  return `reader-${id.slice(0, 8)}.csv`;
}

// The true word at time t on a guided page, or null.
export function trueWordAt(page, t) {
  const hits = page.guided.words.filter((w) => w.actual_onset != null && w.actual_offset != null && w.actual_onset <= t && t < w.actual_offset);
  return hits.length === 1 ? hits[0].index : null;
}
