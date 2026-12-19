// Results viewer: pick or drop exported list session files, analyze them here, pool, draw the chart.
// No network: files are read with the File API and never leave the page.
import { analyzeSession, poolSessions, dwellCsv, CONDITIONS } from "./list/analysis.js";
import { chartBlock, LABELS, CSV_NAME } from "./list/results.js";
import { h } from "./screens.js";

const root = document.getElementById("app");
const loaded = []; // { name, analysis }
const problems = [];

function saveFile(data, type, name) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const fmt = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : "n/a");

async function addFiles(files) {
  for (const f of files) {
    try {
      const exp = JSON.parse(await f.text());
      const a = analyzeSession(exp);
      if (loaded.some((x) => x.analysis.session_id === a.session_id)) {
        problems.push(`${f.name}: already loaded (same session id), skipped.`);
        continue;
      }
      loaded.push({ name: f.name, analysis: a });
    } catch (e) {
      problems.push(`${f.name}: ${e.message}`);
    }
  }
  loaded.sort((p, q) => p.analysis.list_id.localeCompare(q.analysis.list_id, "en", { numeric: true }));
  render();
}

function picker() {
  const input = h("input", { type: "file", accept: ".json,application/json", multiple: "" });
  input.addEventListener("change", () => {
    addFiles([...input.files]);
    input.value = "";
  });
  const zone = h("div", { class: "drop" }, h("p", {}, "Drag session files here, or choose them:"), input);
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    addFiles([...e.dataTransfer.files]);
  });
  return zone;
}

// One row per session, before scaling. The file name sits under the session name to keep the table narrow.
function sessionTable() {
  const head = h(
    "thead",
    {},
    h("tr", {}, h("th", { rowspan: "2" }, "Session"), h("th", { rowspan: "2" }, "Guided items correct"), h("th", { colspan: String(CONDITIONS.length), class: "group-head" }, "Mean dwell time per item, ms (\u00b1 95% CI half-width)")),
    h("tr", {}, CONDITIONS.map((c) => h("th", {}, LABELS[c].join(" ")))),
  );
  const rows = loaded.map(({ name, analysis: a }) => {
    const g = a.guided_accuracy;
    return h(
      "tr",
      {},
      h("td", {}, h("div", {}, a.list_id), h("div", { class: "file" }, name)),
      h("td", {}, Number.isFinite(g?.pct) ? `${g.correct} of ${g.scored} (${fmt(g.pct)}%)` : "n/a"),
      CONDITIONS.map((c) => h("td", { class: "num" }, `${fmt(a.by_condition[c].mean)} \u00b1 ${fmt(a.by_condition[c].ci_half)}`)),
    );
  });
  return h("div", { class: "table-wrap" }, h("table", { class: "sessions" }, head, h("tbody", {}, rows)));
}

function render() {
  const nodes = [
    h("h1", {}, "Results viewer"),
    h("p", { class: "lead" }, "Choose one or more session files (reader-list-...json) from your Downloads folder. The chart and table are computed in this page; nothing is uploaded."),
    picker(),
  ];
  if (problems.length) nodes.push(h("ul", { class: "bad" }, problems.map((p) => h("li", {}, p))));
  if (loaded.length) {
    const pooled = poolSessions(loaded.map((x) => x.analysis));
    window.__pooled = pooled;
    const { fig, png, svg } = chartBlock(pooled, saveFile, h);
    const csv = h("button", {}, "Download per-item dwell (CSV)");
    csv.addEventListener("click", () => saveFile(dwellCsv(pooled), "text/csv", CSV_NAME));
    const clear = h("button", {}, "Clear");
    clear.addEventListener("click", () => {
      loaded.length = 0;
      problems.length = 0;
      render();
    });
    nodes.push(
      fig,
      h("div", { class: "actions" }, png, svg, csv, clear),
      h("h2", {}, "Each session on its own"),
      h("p", {}, "Values before the sessions are scaled to a common mean."),
      sessionTable(),
      h("h2", {}, "How dwell time is measured"),
      h("ul", { class: "notes" },
        h("li", {}, "Gaze is first mapped onto the screen using the guided pass, where the looked-at item is known, then corrected for a small offset on each page."),
        h("li", {}, "In the free pass, each gaze frame (33.3 ms) goes to the nearest item within 180 px. An item's dwell time is the total time of its frames."),
        h("li", {}, "With more than one session, each item's dwell time is multiplied by the mean over all sessions divided by its own session's mean. This removes differences in overall reading speed between sessions."),
        h("li", {}, "The intervals are 95% confidence intervals of the mean, based on the t distribution, and treat items as independent."),
      ),
    );
  }
  nodes.push(h("p", { class: "dim" }, h("a", { href: "./" }, "Back to the start page")));
  root.replaceChildren(...nodes);
  window.__rendered = (window.__rendered ?? 0) + 1;
}

render();
