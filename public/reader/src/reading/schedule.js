// Guided pacing. Pure: no DOM, no timers.
export const PACING_DEFAULTS = { base_ms: 200, per_char_ms: 50, line_start_ms: 150, countdown_ms: 3000 };

export function wordDuration(length, firstOnLine, p = PACING_DEFAULTS) {
  return p.base_ms + p.per_char_ms * length + (firstOnLine ? p.line_start_ms : 0);
}

// words: [{ length, line }] in order. Returns [{ index, onset, offset }] in ms from the
// highlight start, computed once as cumulative sums.
export function buildSchedule(words, p = PACING_DEFAULTS) {
  let t = 0;
  return words.map((w, i) => {
    const first = i === 0 || w.line !== words[i - 1].line;
    const onset = t;
    t += wordDuration(w.length, first, p);
    return { index: i, onset, offset: t };
  });
}

// Index of the word shown at time t (ms from highlight start), or -1 before the start or after the end.
export function wordAt(schedule, t) {
  if (!schedule.length || t < schedule[0].onset || t >= schedule[schedule.length - 1].offset) return -1;
  let lo = 0;
  let hi = schedule.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (schedule[mid].onset <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// Ground-truth record for one guided page. startMs is the highlight start in session ms.
export function createGuidedRecord(schedule, startMs, pacing = PACING_DEFAULTS) {
  return {
    pacing,
    highlight_start_ms: startMs,
    words: schedule.map((s) => ({
      index: s.index,
      planned_onset: startMs + s.onset,
      planned_offset: startMs + s.offset,
      actual_onset: null,
      actual_offset: null,
    })),
    current: -1,
    done: false,
    interrupted: false,
    unusable: false,
  };
}

// A hidden tab spoils guided ground truth only while the highlight runs. Hidden during the
// drift dot or countdown before it, or after it ends, sets the page flag only.
export function markHidden(pageRec) {
  pageRec.flags.tab_hidden = true;
  const g = pageRec.guided;
  if (g && !g.done) g.interrupted = g.unusable = true;
}

// Call once per animation frame with the session time. Moves the actual times when the
// word changes and returns the new current index. A word skipped by a stall keeps null times.
export function advanceGuided(rec, schedule, nowMs) {
  const rel = nowMs - rec.highlight_start_ms;
  const idx = wordAt(schedule, rel);
  if (rel >= schedule[schedule.length - 1].offset) rec.done = true; // also when a stall skipped every word
  if (idx === rec.current) return idx;
  if (rec.current >= 0) rec.words[rec.current].actual_offset = nowMs;
  if (idx >= 0) rec.words[idx].actual_onset = nowMs;
  rec.current = idx;
  return idx;
}
