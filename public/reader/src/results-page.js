// Results viewer: pick or drop exported list session files, analyze them here, pool, draw the chart.
// No network: files are read with the File API and never leave the page.
import { analyzeSession, poolSessions, dwellCsv, CONDITIONS, CONDITION_LABELS } from "./list/analysis.js";
import { chartBlock, summaryLine, CSV_NAME } from "./list/results.js";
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
  const zone = h("div", { class: "drop" }, h("p", {}, "Drop reader-list-*.json session files here, or choose them:"), input);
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

function sessionTable() {
  const head = h("tr", {}, ["file", "list", "guided accuracy", ...CONDITIONS.map((c) => `${CONDITION_LABELS[c]} (ms)`)].map((t) => h("th", {}, t)));
  const rows = loaded.map(({ name, analysis: a }) =>
    h("tr", {}, [name, a.list_id, `${fmt(a.guided_accuracy.pct)}%`, ...CONDITIONS.map((c) => `${fmt(a.by_condition[c].mean)} \u00b1 ${fmt(a.by_condition[c].ci_half)}`)].map((t) => h("td", {}, t))),
  );
  return h("table", { class: "files" }, head, rows);
}

function render() {
  const nodes = [
    h("h1", {}, "Results viewer"),
    h("p", {}, "Load one or more session files exported at the end of a list session. The analysis runs in this page; nothing is uploaded."),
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
      h("p", { class: "summary" }, `${summaryLine(pooled)}${pooled.adjusted ? " (sessions scaled to a common mean)" : ""}.`),
      fig,
      h("div", {}, png, svg, csv, clear),
      h("h2", {}, "Per session (unadjusted, mean \u00b1 95% CI half-width)"),
      sessionTable(),
      h("p", { class: "dim" }, "Each item's dwell is the free-pass time its nearest-item gaze frames add up to (33.3 ms per frame). With several sessions every item's dwell is multiplied by the grand mean over its session's mean, so session-wide speed differences cancel. Intervals treat items as independent."),
    );
  }
  nodes.push(h("p", { class: "dim" }, h("a", { href: "./" }, "Back to the start page")));
  root.replaceChildren(...nodes);
  window.__rendered = (window.__rendered ?? 0) + 1;
}

render();
