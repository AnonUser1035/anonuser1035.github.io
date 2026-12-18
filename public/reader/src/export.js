// Session file. schema_version 1. Numbers and text only, never image data.
import { MATRIX_LAYOUT } from "./features.js";

export const SCHEMA_VERSION = 1;

// Round to d decimals. NaN and Infinity become null (JSON has neither).
function round(v, d) {
  if (typeof v !== "number") return v ?? null;
  return Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null;
}

export function roundArray(a, d) {
  return a ? a.map((v) => round(v, d)) : null;
}

export function roundFeatures(f) {
  if (!f) return null;
  const out = {};
  for (const [k, v] of Object.entries(f)) out[k] = round(v, 6);
  return out;
}

// One gaze-sample record. Later changes only add optional fields.
export function makeSample({ t_ms, video_t_ms = null, frame = null, face = false, features = null, eye_lm = null, matrix = null, vw = null, vh = null, target = null, pred = null }) {
  return {
    t_ms: round(t_ms, 3),
    video_t_ms: video_t_ms === null ? null : round(video_t_ms, 3),
    frame,
    face: !!face,
    features: face ? roundFeatures(features) : null,
    eye_lm: face ? roundArray(eye_lm, 6) : null,
    matrix: face ? roundArray(matrix, 6) : null,
    vw,
    vh,
    target,
    pred: pred ? roundArray(pred, 2) : null,
  };
}

// Browser name, major version and OS only. The user-agent string is never stored.
export function parseBrowser(ua) {
  let name = "unknown";
  let major = null;
  const pick = (re, n) => {
    const m = ua.match(re);
    if (m && name === "unknown") {
      name = n;
      major = Number(m[1]);
    }
  };
  pick(/Edg\/(\d+)/, "Edge");
  pick(/OPR\/(\d+)/, "Opera");
  pick(/Firefox\/(\d+)/, "Firefox");
  pick(/Chrome\/(\d+)/, "Chrome");
  pick(/Version\/(\d+)[^ ]* .*Safari/, "Safari");
  let os = "unknown";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return { browser: name, browser_major: major, os };
}

export function roundSchedule(schedule) {
  return schedule.map((e) => ({ ...e, position: roundArray(e.position, 2), onset: round(e.onset, 3), offset: round(e.offset, 3) }));
}

// s: { id, startWall, endWall, geometry, settings, browser, delegate, video, fps,
//      samples, schedule, fits, validation, events }
export function buildExport(s) {
  return {
    schema_version: SCHEMA_VERSION,
    metadata: {
      session_id: s.id,
      start_time: s.startWall,
      end_time: s.endWall,
      geometry: s.geometry,
      settings: s.settings,
      browser: s.browser.browser,
      browser_major: s.browser.browser_major,
      os: s.browser.os,
      delegate: s.delegate,
      video: s.video,
      fps: s.fps,
      matrix_layout: MATRIX_LAYOUT,
      coordinates: "viewport CSS px, origin top-left, y down; times in ms since session start",
    },
    samples: s.samples,
    schedule: roundSchedule(s.schedule),
    fits: s.fits,
    validation: s.validation,
    events: s.events,
  };
}

export function exportFilename(id) {
  return `reader-${id.slice(0, 8)}.json`;
}

export function exportJson(s) {
  return JSON.stringify(buildExport(s));
}
