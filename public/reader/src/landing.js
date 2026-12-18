// Start page at /reader/ with no params. Pure link building, so tests need no DOM.
export const RECORDING_PARAMS = { colDeg: "6.5", rowDeg: "4.5", guided: "1", itemMs: "600" };

export const RUNS = [
  { list_id: "session-1", label: "Run session 1" },
  { list_id: "session-2", label: "Run session 2" },
  { list_id: "pilot", label: "Run short pilot (20 items)" },
];

export function runHref(listId) {
  const q = new URLSearchParams({ mode: "list", list: listId, ...RECORDING_PARAMS });
  return `index.html?${q.toString()}`;
}

export const RESULTS_HREF = "results.html";

export const LANDING = {
  title: "Reading gaze experiment",
  about: [
    "This page tracks where you look with your webcam while you read short letter strings, some real English words and some not.",
    "It first calibrates on a few dots, then shows the strings in a grid twice: once following a highlight, once at your own pace, and ends with a chart of how long your eyes rested on each kind of item.",
  ],
  privacy: "Video never leaves your browser; nothing is uploaded; you download your own data file.",
  needs: "Use Chrome on a laptop or desktop with a webcam, in good light, about an arm's length from the screen. A session takes about 10 minutes.",
};

// [{ label, href, primary }] in page order: the three runs, then the results viewer.
export function landingLinks() {
  return [...RUNS.map((r, i) => ({ label: r.label, href: runHref(r.list_id), primary: i === 0 })), { label: "Open results viewer", href: RESULTS_HREF, primary: false }];
}
