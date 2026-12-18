// Guided pacing for list items: a flat time per item. The record and the frame logic are the passage ones.
import { createGuidedRecord } from "../reading/schedule.js";

// n items on a page. Returns [{ index, onset, offset }] in ms from the highlight start.
export function itemSchedule(n, itemMs) {
  return Array.from({ length: n }, (_, i) => ({ index: i, onset: i * itemMs, offset: (i + 1) * itemMs }));
}

// Guided record for one page. itemIndices: the list positions shown on the page, in order.
export function createItemRecord(itemIndices, itemMs, startMs, pacing) {
  const sched = itemSchedule(itemIndices.length, itemMs);
  const rec = createGuidedRecord(sched, startMs, pacing);
  rec.words.forEach((w, k) => (w.item_index = itemIndices[k]));
  return { sched, rec };
}
