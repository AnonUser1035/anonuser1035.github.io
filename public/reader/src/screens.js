// DOM screens. Plain elements, text set with textContent only.
import { INSTRUCTIONS, TIME_ESTIMATE } from "./onboarding.js";
import { pxPerCmFromCard, pxPerCmFromDiagonal } from "./geometry.js";

export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
}

const list = (items, tag = "ul") => h(tag, {}, items.map((s) => h("li", {}, s)));
const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "n/a");

export function show(root, ...nodes) {
  root.replaceChildren(...nodes);
}

// Resolves when the button is pressed.
function withButton(label, extra = {}) {
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const btn = h("button", { class: "primary", ...extra }, label);
  btn.addEventListener("click", () => resolve());
  return { btn, done };
}

export function instructionsScreen(root, content = INSTRUCTIONS, time = TIME_ESTIMATE) {
  const { btn, done } = withButton("Continue");
  show(
    root,
    h("h1", {}, content.title),
    h("p", {}, `This takes ${time}. Here is what will happen.`),
    list(content.steps, "ol"),
    h("h2", {}, "Your privacy"),
    list(content.privacy),
    h("h2", {}, "Before you start"),
    list(content.tips),
    h("p", { class: "dim" }, "When you press Continue, your browser will ask to use the camera."),
    btn,
  );
  return done;
}

export function cameraDeniedScreen(root, err) {
  const { btn, done } = withButton("Try again");
  const cam = /NotAllowed|NotFound|NotReadable|Overconstrained|Security/.test(err?.name ?? "");
  show(
    root,
    h("h1", {}, cam ? "The camera is needed" : "The tracker could not start"),
    h("p", {}, cam ? "Eye tracking needs the camera. It was blocked or not found." : "Something went wrong while loading. Reload the page, or try again."),
    cam ? list([
      "Click the camera icon in the address bar and choose Allow, then press Try again.",
      "Close other apps that may be using the camera.",
    ]) : null,
    h("p", { class: "dim" }, `Detail: ${err?.name ?? "error"}`),
    btn,
  );
  return done;
}

export function loadingScreen(root, text) {
  show(root, h("h1", {}, text));
}

// Shows status lines until the participant continues.
export function trackingCheckScreen(root, video, getStatus, getLast, debug) {
  const { btn, done } = withButton("Continue");
  const status = h("div", { class: "readout" });
  const dbg = debug ? h("div", { class: "readout" }) : null;
  video.className = "cam-large";
  show(
    root,
    h("h1", {}, "Check your camera"),
    h("p", {}, "Your face should be in the picture, evenly lit."),
    h("div", { class: "cam-space" }),
    status,
    dbg,
    btn,
  );
  const timer = setInterval(() => {
    const s = getStatus();
    status.textContent =
      `face: ${s.face ? "yes" : "no"}\n` +
      `delegate: ${s.delegate ?? "?"}\n` +
      `processing fps: ${fmt(s.proc_fps)}   camera fps: ${fmt(s.cam_fps)}\n` +
      `video: ${s.video_w} x ${s.video_h}`;
    if (dbg) {
      const f = getLast();
      dbg.textContent = f
        ? `head x ${fmt(f.head_tx, 2)}  y ${fmt(f.head_ty, 2)}  z ${fmt(f.head_tz, 2)} cm\n` +
          `yaw ${fmt(f.yaw)}  pitch ${fmt(f.pitch)}  roll ${fmt(f.roll)}\n` +
          `iris x l ${fmt(f.iris_x_l, 3)} r ${fmt(f.iris_x_r, 3)}   iris y l ${fmt(f.iris_y_l, 3)} r ${fmt(f.iris_y_r, 3)}\n` +
          `blink_r ${fmt(f.blink_r, 2)}   blink_l ${fmt(f.blink_l, 2)}`
        : "no face";
    }
  }, 150);
  return done.then(() => clearInterval(timer));
}

// Card match, with a diagonal fallback. Resolves { method, pxPerCm }.
export function geometryScreen(root) {
  return new Promise((resolve) => {
    const box = h("div", { class: "card-box" }, "card width");
    const slider = h("input", { type: "range", min: "150", max: "700", step: "1", value: "400", "aria-label": "Card width" });
    const setW = () => (box.style.width = `${slider.value}px`);
    slider.addEventListener("input", setW);
    setW();
    const ok = h("button", { class: "primary" }, "This matches my card");
    ok.addEventListener("click", () => resolve({ method: "card", pxPerCm: pxPerCmFromCard(Number(slider.value)) }));

    const inches = h("input", { type: "number", min: "5", max: "40", step: "0.1", value: "14", "aria-label": "Screen diagonal in inches" });
    const useDiag = h("button", {}, "Use screen size");
    useDiag.addEventListener("click", () => {
      const v = Number(inches.value);
      if (v > 4 && v < 60) resolve({ method: "diagonal", pxPerCm: pxPerCmFromDiagonal(v, screen.width, screen.height) });
    });
    show(
      root,
      h("h1", {}, "Measure your screen"),
      h("p", {}, "Hold a credit card flat against the screen, beside the box. Drag the slider until the box is exactly as wide as the card."),
      box,
      slider,
      h("div", {}, ok),
      h("h2", {}, "No card?"),
      h("p", {}, "Enter your screen diagonal in inches instead (a 14 inch laptop is 14)."),
      h("div", {}, inches, " inches ", useDiag),
    );
    slider.focus();
  });
}

export function readyScreen(root, title, lines, label) {
  const { btn, done } = withButton(label);
  show(root, h("h1", {}, title), list(lines), btn);
  return done;
}

export function messageScreen(root, title, text, label) {
  const { btn, done } = withButton(label);
  show(root, h("h1", {}, title), h("p", {}, text), btn);
  return done;
}

// Report screen. Resolves with "read", "live", "recal" or "download".
export function reportScreen(root, { report, fit, excluded, validationExcluded, attempt }, continueLabel = "Continue to reading") {
  return new Promise((resolve) => {
    const r = report;
    const d60 = r.deg_at_60cm;
    const dz = r.deg_at_head_z;
    const fl = r.flag;
    const rows = (pairs) => h("table", {}, pairs.map(([a, b]) => h("tr", {}, h("th", {}, a), h("td", {}, b))));
    const perPoint = h(
      "table",
      {},
      h("tr", {}, ["point", "n", "median px", "bias x, y px", "precision px"].map((t) => h("th", {}, t))),
      r.per_point.map((p) =>
        h("tr", {}, [
          `(${fmt(p.target[0], 0)}, ${fmt(p.target[1], 0)})`,
          String(p.n),
          fmt(p.median_px),
          `${fmt(p.bias_px[0])}, ${fmt(p.bias_px[1])}`,
          fmt(p.precision_px),
        ].map((t) => h("td", {}, t))),
      ),
    );
    const nodes = [h("h1", {}, `Accuracy report (attempt ${attempt})`)];
    if (fl.too_inaccurate) {
      nodes.push(
        h(
          "div",
          { class: "flag" },
          h("strong", {}, `Too inaccurate to build on: median error ${fmt(fl.median_deg)} deg is above ${fl.threshold_deg} deg.`),
          h("div", {}, fl.used_60cm_fallback
            ? `Head distance from the camera (${fmt(r.median_head_z_cm, 0)} cm) is outside 30 to 80 cm, so 60 cm was used.`
            : `Measured at ${fmt(fl.distance_cm, 0)} cm, your head distance from the camera.`),
        ),
      );
    } else {
      nodes.push(h("p", {}, `Median error ${fmt(fl.median_deg)} deg, within the ${fl.threshold_deg} deg limit` +
        (fl.used_60cm_fallback ? " (60 cm used: head distance out of range)." : ` (at ${fmt(fl.distance_cm, 0)} cm).`)));
    }
    nodes.push(
      h("h2", {}, "Error"),
      rows([
        ["mean / median / p90 (px)", `${fmt(r.mean_px)} / ${fmt(r.median_px)} / ${fmt(r.p90_px)}`],
        ["mean / median / p90 (deg at 60 cm)", `${fmt(d60.mean_deg)} / ${fmt(d60.median_deg)} / ${fmt(d60.p90_deg)}`],
        [`mean / median / p90 (deg at ${fmt(r.median_head_z_cm, 0)} cm, from head z)`, dz ? `${fmt(dz.mean_deg)} / ${fmt(dz.median_deg)} / ${fmt(dz.p90_deg)}` : "n/a"],
        ["mean abs error x / y (px)", `${fmt(r.mean_abs_x_px)} / ${fmt(r.mean_abs_y_px)}`],
        ["bias x, y (px)", `${fmt(r.bias_px[0])}, ${fmt(r.bias_px[1])}`],
        ["scatter (px)", fmt(r.scatter_px)],
        ["precision, within point (px)", fmt(r.precision_px)],
        ["frames", String(r.n_frames)],
      ]),
      h("p", { class: "dim" }, "Bias is a steady offset. Scatter is the rest. A per-session offset can absorb bias, not scatter."),
      h("h2", {}, "Per validation point"),
      perPoint,
      h("h2", {}, "Fit"),
      rows([
        ["feature set / lambda", `${fit.feature_set} / ${fit.lambda}`],
        ["leave-one-point-out error (px)", fmt(fit.cv_mean_px)],
        ["calibration points used", `${fit.n_points}${excluded.length ? `, excluded: ${excluded.map((e) => e.point).join(", ")}` : ""}`],
        ["validation points excluded", validationExcluded.length ? validationExcluded.map((e) => e.point - 100).join(", ") : "none"],
        ["processing / camera fps (median)", `${fmt(r.fps?.median_processing_fps)} / ${fmt(r.fps?.median_camera_fps)}`],
        ["dropped frames", r.fps?.dropped_frame_share == null ? "n/a" : `${fmt(r.fps.dropped_frame_share * 100)} %`],
      ]),
      h("p", { class: "dim" }, "The leave-one-point-out number runs higher than validation: each corner is predicted by extrapolating, validation points lie inside the grid. Use it to choose a model, use validation to report."),
    );
    const btn = (label, v, cls = "") => {
      const b = h("button", { class: cls }, label);
      b.addEventListener("click", () => resolve(v));
      return b;
    };
    nodes.push(h("div", {}, btn(continueLabel, "read", "primary"), btn("Show live gaze dot", "live"), btn("Recalibrate", "recal"), btn("Download session file", "download")));
    show(root, ...nodes);
  });
}

// Live view: resolves with "read", "recal", "report" or "download".
export function liveScreen(root, continueLabel = "Continue to reading") {
  return new Promise((resolve) => {
    const btn = (label, v, cls = "") => {
      const b = h("button", { class: cls }, label);
      b.addEventListener("click", () => resolve(v));
      return b;
    };
    show(
      root,
      h("div", { class: "hud" }, h("div", { class: "dim" }, "The blue dot follows your gaze."), btn(continueLabel, "read", "primary"), btn("Recalibrate", "recal"), btn("Report", "report"), btn("Download session file", "download")),
    );
  });
}

// Shown once when validation is flagged. Resolves "recal" or "continue".
export function recalOfferScreen(root) {
  return new Promise((resolve) => {
    const btn = (label, v, cls = "") => {
      const b = h("button", { class: cls }, label);
      b.addEventListener("click", () => resolve(v));
      return b;
    };
    show(
      root,
      h("h1", {}, "Recalibrate before reading?"),
      h("p", {}, "The accuracy check came out poor, so gaze on the text will be rough. A second calibration usually helps: keep your head still and look at each dot."),
      h("div", {}, btn("Recalibrate (recommended)", "recal", "primary"), btn("Continue anyway", "continue")),
    );
  });
}

// End screen. Calls onChoice("json" | "csv") each time a download is pressed.
// results (list mode): { fig, png, svg } for the chart, or { error } when it could not be made.
export function finishScreen(root, { pages, clicks, samples }, onChoice, results = null) {
  const json = h("button", { class: "primary" }, "Download session file");
  json.addEventListener("click", () => onChoice("json"));
  const csv = h("a", { href: "#", class: "dim" }, "Also download the gaze samples as CSV");
  csv.addEventListener("click", (e) => {
    e.preventDefault();
    onChoice("csv");
  });
  const table = h("table", {}, [["Pages read", pages], ["Clicks logged", clicks], ["Gaze samples recorded", samples]].map(([a, b]) => h("tr", {}, h("th", {}, a), h("td", {}, String(b)))));
  if (results) root.classList.add("wide");
  const nodes = [
    h("h1", {}, "Session complete"),
    h("p", { class: "lead" }, "Thank you. Download your session file now. If you close this tab first, the session is lost."),
    h("div", {}, json),
    h("p", {}, csv),
    results?.fig ? h("h2", {}, "Your results") : null,
    results?.fig ?? null,
    results?.fig ? h("div", { class: "actions" }, results.png ?? null, results.svg ?? null) : null,
    results?.error ? h("p", { class: "bad" }, results.error) : null,
    h("h2", {}, "Session details"),
    table,
    h("p", { class: "dim" }, "Nothing has been uploaded. The file is saved only on this computer. Send it to the researcher yourself."),
  ];
  show(root, ...nodes.filter((n) => n != null));
}

// List mode: pick a list from lists/index.json. Resolves with the chosen list_id.
export function listPickerScreen(root, entries) {
  return new Promise((resolve) => {
    const rows = entries.map((e) => {
      const b = h("button", {}, `${e.title}`);
      b.addEventListener("click", () => resolve(e.list_id));
      const meta = [e.list_id, e.kind, `${e.n_items} items`, e.block != null ? `block ${e.block}` : null, e.repetition != null ? `repetition ${e.repetition}` : null, e.warnings ? `${e.warnings} warnings` : null].filter(Boolean).join(", ");
      return h("li", {}, b, h("span", { class: "dim" }, meta));
    });
    show(
      root,
      h("h1", {}, "Choose a list"),
      entries.length ? h("ul", { class: "picker" }, rows) : h("p", {}, "No lists in lists/index.json. Run node tools/make-list-index.js."),
      h("p", { class: "dim" }, "Or open ?mode=list&list=<list_id> directly."),
    );
  });
}

// Shows a problem and stops. No button: fix the cause and reload.
export function stopScreen(root, title, text, linkText = null, href = null) {
  show(root, h("h1", {}, title), h("p", {}, text), linkText ? h("p", {}, h("a", { href }, linkText)) : null);
}

// List mode count task. Resolves with the whole number entered.
export function taskScreen(root, prompt) {
  return new Promise((resolve) => {
    const input = h("input", { type: "number", min: "0", step: "1", inputmode: "numeric", "aria-label": "Your count" });
    const btn = h("button", { class: "primary" }, "Submit");
    btn.disabled = true;
    const ok = () => /^\d{1,4}$/.test(input.value.trim());
    input.addEventListener("input", () => (btn.disabled = !ok()));
    const submit = () => {
      if (ok()) resolve(Number(input.value.trim()));
    };
    btn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submit();
    });
    show(root, h("h1", {}, "One question"), h("p", {}, prompt), h("div", {}, input, " ", btn), h("p", { class: "dim" }, "Enter a whole number. Your best guess is fine."));
    input.focus();
  });
}

// Start page: what the experiment is, what you do, what you need, privacy, then the run links and the results viewer.
export function landingScreen(root, content, links) {
  root.classList.add("prose");
  show(
    root,
    h("h1", {}, content.title),
    ...content.about.map((t) => h("p", { class: "lead" }, t)),
    h("h2", {}, "What you do"),
    list(content.steps, "ol"),
    h("p", {}, content.time),
    h("h2", {}, "What you need"),
    list(content.needs),
    h("h2", {}, "Privacy"),
    h("p", { class: "privacy" }, content.privacy),
    h("h2", {}, "Start"),
    h("nav", { class: "runs" }, links.map((l) => h("a", { class: `btn${l.primary ? " primary" : ""}`, href: l.href }, l.label))),
  );
}
