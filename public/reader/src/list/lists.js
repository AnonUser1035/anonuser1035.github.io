// List files (reader-list/1) and list-mode settings. Pure: no DOM.
export const LIST_SCHEMA = "reader-list/1";
export const KINDS = ["main", "pilot"];
export const CONDITIONS = ["word", "pseudo_similar", "pseudo_dissimilar", "scrambled"];
// The export adds these to each item, so a list must not already use them (item_index may equal the position).
export const RESERVED_ITEM_KEYS = ["boxes"];
// Safe in a URL, a file name and a fetch path.
export const LIST_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export const LIST_DEFAULTS = {
  item_ms: 700, // guided time per item
  countdown_ms: 2000, // before each guided page
  font_deg: 1.0,
  col_deg: 9, // horizontal center-to-center spacing
  row_deg: 5, // vertical row pitch
  margin_deg: 3, // free space from every screen edge to any item box
  distance_cm: 60, // assumed, as for passages
};

const isInt = (v) => Number.isInteger(v);
const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const nullOrPosInt = (v) => v === null || (isInt(v) && v >= 1);

// Returns { problems, warnings }. Problems block the run, warnings are shown and exported.
// fileId: the name the file was loaded as, if any.
export function checkList(list, fileId = null) {
  const problems = [];
  const warnings = [];
  if (!list || typeof list !== "object" || Array.isArray(list)) return { problems: ["not an object"], warnings };
  if (list.schema !== LIST_SCHEMA) problems.push(`schema must be "${LIST_SCHEMA}"`);
  if (typeof list.list_id !== "string" || !LIST_ID_RE.test(list.list_id)) problems.push("list_id missing or not file-name safe");
  if (!isStr(list.title)) problems.push("title");
  if (!KINDS.includes(list.kind)) problems.push(`kind must be one of ${KINDS.join(", ")}`);
  if (!("block" in list) || !nullOrPosInt(list.block)) problems.push("block must be a whole number >= 1 or null");
  if (!("repetition" in list) || !nullOrPosInt(list.repetition)) problems.push("repetition must be a whole number >= 1 or null");
  if (!("seed" in list) || !(list.seed === null || Number.isFinite(list.seed))) problems.push("seed must be a number or null");
  if (!list.task || !isStr(list.task.prompt)) problems.push("task.prompt");
  if (!list.task || !isInt(list.task.answer) || list.task.answer < 0) problems.push("task.answer must be a whole number >= 0");
  if (!Array.isArray(list.items) || !list.items.length) {
    problems.push("items must be a non-empty array");
    return { problems, warnings };
  }
  const seen = new Set();
  list.items.forEach((it, i) => {
    const at = `item ${i}`;
    if (!it || typeof it !== "object" || Array.isArray(it)) {
      problems.push(`${at} is not an object`);
      return;
    }
    if (!isStr(it.item_id)) problems.push(`${at} item_id`);
    else if (seen.has(it.item_id)) problems.push(`${at} duplicate item_id ${it.item_id}`);
    else seen.add(it.item_id);
    if (!isStr(it.text) || /\s/.test(it.text)) problems.push(`${at} text must be one string with no spaces`);
    if (!CONDITIONS.includes(it.condition)) problems.push(`${at} condition must be one of ${CONDITIONS.join(", ")}`);
    for (const k of RESERVED_ITEM_KEYS) if (k in it) problems.push(`${at} uses the reserved field ${k}`);
    if ("item_index" in it && it.item_index !== i) problems.push(`${at} item_index is not its position`);
    if ("length" in it && isStr(it.text) && it.length !== [...it.text].length) warnings.push(`${at} length ${it.length} differs from the text (${[...it.text].length})`);
  });
  const nonWords = list.items.filter((it) => it && it.condition !== "word").length;
  if (list.task && isInt(list.task.answer) && list.task.answer !== nonWords) warnings.push(`task.answer ${list.task.answer} differs from the ${nonWords} non-word items`);
  if (fileId != null && list.list_id !== fileId) warnings.push(`file ${fileId}.json holds list_id ${list.list_id}`);
  return { problems, warnings };
}

// Deep copy, so later code never changes the loaded file. Unknown fields are kept.
export const copyList = (list) => JSON.parse(JSON.stringify(list));

// Fetches lists/<id>.json relative to baseUrl. Returns { list, warnings } or throws with the problems.
export async function loadList(id, fetchFn, baseUrl) {
  if (typeof id !== "string" || !LIST_ID_RE.test(id)) throw new Error(`Bad list id: ${String(id).slice(0, 80)}`);
  const res = await fetchFn(new URL(`lists/${id}.json`, baseUrl));
  if (!res.ok) throw new Error(`List ${id} not found (HTTP ${res.status}).`);
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`List ${id} is not valid JSON.`);
  }
  const { problems, warnings } = checkList(data, id);
  if (problems.length) throw new Error(`List ${id} is not valid: ${problems.join("; ")}`);
  return { list: copyList(data), warnings };
}

// URL settings. get(name) returns the raw value or null. Bad or non-positive numbers fall back to the default.
export function listSettings(get, list) {
  const num = (k, d) => {
    const raw = get(k);
    const v = raw == null || raw === "" ? NaN : Number(raw);
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  const g = get("guided");
  const guided = g === "1" ? true : g === "0" ? false : list?.kind === "pilot";
  const D = LIST_DEFAULTS;
  return {
    guided,
    guided_source: g === "1" || g === "0" ? "url" : "default_for_kind",
    item_ms: num("itemMs", D.item_ms),
    countdown_ms: num("countdownMs", D.countdown_ms),
    count: get("count") === "list" ? "list" : "page", // page: answer per free page; list: one question at the end
    layout: {
      font_deg: num("fontDeg", D.font_deg),
      col_deg: num("colDeg", D.col_deg),
      row_deg: num("rowDeg", D.row_deg),
      margin_deg: num("marginDeg", D.margin_deg),
      distance_cm: D.distance_cm,
    },
  };
}
