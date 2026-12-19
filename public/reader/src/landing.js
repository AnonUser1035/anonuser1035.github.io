// Start page at /reader/ with no params. Pure link building, so tests need no DOM.
export const RECORDING_PARAMS = { colDeg: "6.5", rowDeg: "4.5", guided: "1", itemMs: "600" };

export const RUNS = [
  { list_id: "session-1", label: "Run session 1" },
  { list_id: "session-2", label: "Run session 2" },
  { list_id: "pilot", label: "Try the short pilot (20 items)" },
];

export function runHref(listId) {
  const q = new URLSearchParams({ mode: "list", list: listId, ...RECORDING_PARAMS });
  return `index.html?${q.toString()}`;
}

export const RESULTS_HREF = "results.html";

export const LANDING = {
  title: "Reading experiment with webcam eye tracking",
  about: [
    "You read lists of real words, pseudowords (letter strings that look like words but are not) and scrambled letter strings while your webcam estimates where you are looking.",
    "The experiment measures how long your eyes stay on each item, to compare how long each kind of string holds the eyes.",
  ],
  steps: [
    "Measure your screen with a credit card, then look at a few yellow dots so the tracker can calibrate.",
    "Guided pass: follow a yellow highlight as it moves from item to item.",
    "Free pass: read each page at your own pace, then click how many items on it were not real words.",
    "Download your data file at the end.",
  ],
  time: "Each session takes about 5 minutes. Run session 1, then session 2. The pilot is a short practice version.",
  privacy: "The video stays in your browser. Nothing is uploaded. At the end you download your own data file.",
  needs: [
    "A laptop with a webcam",
    "Google Chrome",
    "Good light on your face from the front, not a window behind you",
    "A steady seat about an arm's length from the screen, keeping that distance throughout",
  ],
};

// [{ label, href, primary }] in page order: the three runs, then the results viewer.
export function landingLinks() {
  return [...RUNS.map((r, i) => ({ label: r.label, href: runHref(r.list_id), primary: i === 0 })), { label: "Open the results viewer", href: RESULTS_HREF, primary: false }];
}
