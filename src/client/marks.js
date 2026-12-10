// @ts-check
/*
 * Pen doodles. Every click on the strip doodles on the beat it holds, the
 * way a reader scribbles on a printout: something from Ryan's life for that
 * beat (each beat has two or so, in a random order, none twice until they
 * run out; then idle scribbles). It lands where you click: a low click draws
 * low, a high click high. Some doodles belong to the trace (a jay on the R
 * peak, a ball kicked to the next beat's); the rest go wherever there's
 * room near the click, a little different each time (size, tilt, mirrored
 * where that doesn't matter, loops left open, a line gone over twice).
 *
 * Nothing overlaps: an occupancy map of the actual ink (0.5 mm cells, with
 * a little padding) is checked before a doodle is drawn and filled the
 * moment it is, so rapid clicks can't collide. As the paper fills, doodles
 * shrink to fit, then land further out with an arrow back to their beat;
 * only when nothing fits anywhere does the oldest give way.
 *
 * The held beat's fresh marks are in the pen's crimson; once another beat
 * is held, or none, they dry to the reader's navy. They stay until the
 * printout is torn off (fidgets.js), and go with the torn sheet. They're
 * written stroke by stroke at a hand's pace; under reduced motion they
 * appear whole. Hidden from screen readers, like the rest of the drawing.
 */
function startMarks() {
  const strip = document.querySelector('.strip');
  const svg = strip?.querySelector('.strip-svg');
  const pen = svg?.querySelector('.strip-pen');
  if (
    !(strip instanceof HTMLElement) ||
    !(svg instanceof SVGSVGElement) ||
    !pen
  ) {
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const { dataset } = strip;
  // The paper in mm: its size, the baseline, how high the R peaks reach,
  // and how high the P and T waves peak and how low Q and S dip.
  const W = Number(dataset.width);
  const H = Number(dataset.height);
  const BASE = Number(dataset.baseline);
  const TOP = Number(dataset.markerY);
  const [P_Y, T_Y, Q_Y, S_Y] = (dataset.waveY ?? '').split(' ').map(Number);
  const END = Number(pen.getAttribute('cx'));
  const beats = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-beat'),
  ]);
  /**
   * Each beat's landmarks, mm: R peak, P onset, peak and end, QRS onset and
   * end, T start, peak and end.
   * @typedef {{ x: number, p: number, pPeak: number, pEnd: number, on: number, off: number, tStart: number, tPeak: number, t: number }} Geo
   */
  const geo = beats.map((beat) => {
    const [pPeak, pEnd, on, off, tStart, tPeak] = (beat.dataset.waves ?? '')
      .split(' ')
      .map(Number);
    const { x, p, t } = beat.dataset;
    return /** @type {Geo} */ ({
      x: Number(x),
      p: Number(p),
      pPeak,
      pEnd,
      on,
      off,
      tStart,
      tPeak,
      t: Number(t),
    });
  });

  /** @param {number} a @param {number} b */
  const rnd = (a, b) => a + Math.random() * (b - a);
  /** @param {number} p */
  const chance = (p) => Math.random() < p;
  /** @template T @param {T[]} list @returns {T[]} */
  const shuffled = (list) => {
    const out = [...list];
    for (let j = out.length - 1; j > 0; j--) {
      const r = Math.floor(Math.random() * (j + 1));
      [out[j], out[r]] = [out[r], out[j]];
    }
    return out;
  };

  /**
   * @typedef {[number, number]} Pt
   * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box
   * @typedef {{ d: string, length: number, text: boolean, runs: Pt[][] }} Stroke
   * @typedef {{ strokes: Stroke[], text: Box[] }} Note
   * @typedef {{ h: number, slant: number, tilt: number, shake: number, speed: number, width: number }} Hand
   */
  /** @returns {Hand} */
  const hand = () => ({
    h: rnd(2.2, 2.7), // cap height, mm
    slant: rnd(0.06, 0.34),
    tilt: rnd(-0.08, 0.08), // radians
    shake: rnd(0.035, 0.065), // share of the cap height
    speed: rnd(36, 60), // mm/s with the pen down
    width: rnd(0.22, 0.32), // mm
  });

  /**
   * The hand: single strokes on a 20-unit cap height, y down from the cap
   * line to the baseline at 20, as x,y letter pairs (a is 0, z is 25),
   * strokes split by spaces. A repeated point is a corner.
   * @type {Record<string, number[][]>}
   */
  const GLYPHS = Object.fromEntries(
    Object.entries({
      1: 'cegagagu',
      2: 'bfebialdkibubumt',
      '.': 'btcu',
      R: 'babu bbhaldkifkbkbkflmu',
      a: 'ilfjclbpctfuis ijiu',
      b: 'cabubucogjjlkqgubt',
      c: 'ilfjclbpctfuis',
      e: 'bpioilfjclbpctfuit',
      f: 'icfadcdu ajhj',
      i: 'cjcu cfcg',
      l: 'cacthu',
      p: 'cibz ckgijkjpfscr',
      r: 'bjbu bmdjgijj',
      s: 'ikeibkcngpiseuat',
      t: 'dcdretgu aihi',
      u: 'bjbqdtguiq ijju',
      x: 'bjiu ijbu',
      y: 'bjer jjgsdwby',
      z: 'bjijijbubuiu',
      ':': 'cjck ctcu',
      '*': 'fffp bijm bmji',
      '?': 'cfdbhajefkfo ftfu',
    }).map(([ch, strokes]) => [
      ch,
      strokes
        .split(' ')
        .map((stroke) => [...stroke].map((c) => c.charCodeAt(0) - 97)),
    ]),
  );
  const GAP = 4;
  /** @type {Record<string, number>} */
  const WIDTHS = Object.fromEntries(
    Object.entries(GLYPHS).map(([ch, strokes]) => [
      ch,
      Math.max(...strokes.flatMap((s) => s.filter((_, k) => k % 2 === 0))),
    ]),
  );
  /** @param {string} ch units, with the space after it */
  const advance = (ch) => (WIDTHS[ch] ?? 6) + GAP;
  /** @param {string} str @param {number} h cap height, mm */
  const measure = (str, h) =>
    (([...str].reduce((w, ch) => w + advance(ch), 0) - GAP) * h) / 20;

  /** @param {Pt[]} pts @param {number} [pad] */
  const boxOf = (pts, pad = 0.3) => ({
    x0: Math.min(...pts.map((p) => p[0])) - pad,
    y0: Math.min(...pts.map((p) => p[1])) - pad,
    x1: Math.max(...pts.map((p) => p[0])) + pad,
    y1: Math.max(...pts.map((p) => p[1])) + pad,
  });
  /** @param {number} n */
  const f = (n) => String(Math.round(n * 100) / 100);

  /**
   * One pen stroke through runs of points, smooth along each run and turning
   * sharply where one run meets the next.
   * @param {Pt[][]} runs @param {boolean} text
   * @returns {Stroke}
   */
  const stroke = (runs, text) => {
    let d = `M${f(runs[0][0][0])} ${f(runs[0][0][1])}`;
    let length = 0;
    for (const run of runs) {
      for (let k = 0; k < run.length - 1; k++) {
        const a = run[k - 1] ?? run[k];
        const b = run[k];
        const c = run[k + 1];
        const e = run[k + 2] ?? c;
        d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
        length += Math.hypot(c[0] - b[0], c[1] - b[1]);
      }
    }
    return { d, length, text, runs };
  };
  /**
   * Runs of points, split at the corners (a repeated point).
   * @param {number[]} flat
   */
  const runsOf = (flat) => {
    /** @type {Pt[][]} */
    const runs = [[]];
    for (let k = 0; k < flat.length; k += 2) {
      const run = runs[runs.length - 1];
      const last = run[run.length - 1];
      /** @type {Pt} */
      const point = [flat[k], flat[k + 1]];
      if (last && last[0] === point[0] && last[1] === point[1]) {
        runs.push([point]);
      } else {
        run.push(point);
      }
    }
    return runs;
  };
  /**
   * Moves every point by `move`, the same point the same way, so corners
   * and closed loops stay joined.
   * @param {Pt[][]} runs @param {(p: Pt) => Pt} move
   */
  const shake = (runs, move) => {
    /** @type {Map<string, Pt>} */
    const moved = new Map();
    return runs.map((run) =>
      run.map((p) => {
        const key = `${p[0]} ${p[1]}`;
        let to = moved.get(key);
        if (!to) moved.set(key, (to = move(p)));
        return to;
      }),
    );
  };

  /** @returns {Note} */
  const note = () => ({ strokes: [], text: [] });
  /**
   * A figure (mm), drawn with a slightly unsteady hand.
   * @param {Note} n @param {Pt[][]} runs @param {number} [unsteady] mm
   */
  const draw = (n, runs, unsteady = 0.14) => {
    // Straight lines bow a little, the way a hand draws them.
    const bowed = runs.map((run) => {
      if (run.length !== 2) return run;
      const [[x0, y0], [x1, y1]] = run;
      const long = Math.hypot(x1 - x0, y1 - y0);
      if (long < 1) return run;
      const bow = rnd(-1, 1) * Math.min(0.3, long * 0.05);
      /** @type {Pt} */
      const mid = [
        (x0 + x1) / 2 - ((y1 - y0) / long) * bow,
        (y0 + y1) / 2 + ((x1 - x0) / long) * bow,
      ];
      return [run[0], mid, run[1]];
    });
    const drawn = shake(bowed, ([x, y]) => [
      x + rnd(-unsteady, unsteady),
      y + rnd(-unsteady, unsteady),
    ]);
    n.strokes.push(stroke(drawn, false));
  };
  /**
   * Writes `str` in the hand, its baseline at y, starting, centered on or
   * ending at x (align 0, 0.5 or 1).
   * @param {Note} n @param {string} str @param {number} x @param {number} y
   * @param {Hand} by @param {number} [align] @param {number} [scale]
   */
  const write = (n, str, x, y, by, align = 0.5, scale = 1) => {
    const h = by.h * scale;
    const unit = h / 20;
    const w = measure(str, h);
    const cos = Math.cos(by.tilt);
    const sin = Math.sin(by.tilt);
    const left = x - align * (w + h * by.slant * 0.5);
    /** @param {number} lx @param {number} ly @returns {Pt} */
    const place = (lx, ly) => [
      left + lx * cos - ly * sin,
      y + lx * sin + ly * cos,
    ];
    const jitter = () => rnd(-1, 1) * by.shake * h;
    let along = 0;
    let wander = 0;
    for (const ch of str) {
      const size = unit * rnd(0.88, 1.1);
      wander += rnd(-0.05, 0.05) * h;
      const lift = wander + rnd(-0.06, 0.06) * h;
      const turn = rnd(-0.09, 0.09);
      const lean = by.slant + rnd(-0.07, 0.07);
      const glyph = (GLYPHS[ch] ?? []).map(runsOf);
      const at = along;
      const moved = shake(glyph.flat(), ([gx, gy]) => {
        const lx = gx * size;
        const ly = (gy - 20) * size;
        const up = lx * Math.sin(turn) + ly * Math.cos(turn) + lift + jitter();
        return place(
          at + lx * Math.cos(turn) - ly * Math.sin(turn) - up * lean + jitter(),
          up,
        );
      });
      // Back into strokes: each stroke's runs, in order.
      let k = 0;
      for (const runs of glyph) {
        const parts = moved.slice(k, k + runs.length);
        const end = parts[parts.length - 1];
        if (end.length > 1 && chance(0.3)) {
          const [px, py] = end[end.length - 2];
          const [ex, ey] = end[end.length - 1];
          const long = Math.hypot(ex - px, ey - py) || 1;
          const flick = rnd(0.05, 0.12) * h;
          parts[parts.length - 1] = [
            ...end,
            [ex + ((ex - px) / long) * flick, ey + ((ey - py) / long) * flick],
          ];
        }
        n.strokes.push(stroke(parts, true));
        k += runs.length;
      }
      along += (advance(ch) + rnd(-1.2, 1.2)) * unit;
    }
    // Only the p in bpm reaches below the baseline.
    const below = (str.includes('p') ? 0.25 : 0.05) * h;
    n.text.push(
      boxOf(
        [
          place(0, -h),
          place(w + h * by.slant, -h),
          place(0, below),
          place(w, below),
        ],
        0.45,
      ),
    );
  };

  /**
   * An arrow from one point to another, slightly bowed.
   * @param {Note} n @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
   */
  const arrow = (n, x0, y0, x1, y1) => {
    const a = Math.atan2(y1 - y0, x1 - x0);
    const bow = rnd(-0.3, 0.3);
    /** @type {Pt} */
    const mid = [
      (x0 + x1) / 2 - Math.sin(a) * bow,
      (y0 + y1) / 2 + Math.cos(a) * bow,
    ];
    /** @type {Pt} */
    const tip = [x1, y1];
    draw(n, [[[x0, y0], mid, tip]], 0.05);
    const size = rnd(0.7, 0.95);
    const spread = rnd(0.4, 0.6);
    /** @param {number} side @returns {Pt} */
    const back = (side) => [
      x1 - Math.cos(a + side * spread) * size,
      y1 - Math.sin(a + side * spread) * size,
    ];
    draw(
      n,
      [
        [back(1), tip],
        [tip, back(-1)],
      ],
      0.05,
    );
  };

  /* ===== the doodles =====
   * One list a beat. A doodle is [flags, anchor, ...parts], a part
   * [x, y, u, strokes, ...words]: strokes are letter pairs on a 25 x 25
   * grid of u mm, centered on (x, y) from the anchor (the R tip or the T
   * peak for doodles that belong to the trace, the doodle's own center
   * for the rest, "F"), like GLYPHS; a "." leads a dotted stroke and a ":"
   * a dashed one; words are [text, x, y, scale, align]. Flag m: may be
   * mirrored. "kick" and "sig" are drawn by code.
   */
  const DOODLES = JSON.parse(
    '[[["","F",[0,0,0.25,"cflftfvfwgwiwrwsvtttgtfsereqenemflhlmlsl"]],["","F",[0,0,0.35,"fcmcmcmcmcududududununununmnmnmnmnfnfnfnfnfc lcln liui igjkjkghghkhkhgkgkig dady"]]],[["m","R",[-0.7,-2.6,0.35,"xlvltjtgrephnjlljnfpbsbtcugsjrmrprrptnulxl nmkohp prot sjsk"]],["","F",[0,0,0.3,"bncifekdqdufwkwotqqpnqksgsdqbn ejhgjjmgojqgti dnglinllnnqltn grjpno rqstvuxswq stvs msnvpwps"]]],[["","R",[0,-2.8,0.35,"hqipjolomonopoqprq eogmhlkkmkokrlsmuo bmdjfhjgmgpgthvjxm nsmslsmrns"]],["","F",[1.9,0,0.2,"mamw hqmymymymyrq",["bp",-1.7,0.7,0.95,0.5]]]],["kick",["","F",[0,0,0.3,"odnflfkdlbnbod lgmlop mipkrj oprtsx opktgu cghg blgl dqhq xhwjvkskrjsithwhxh"]]],[["","F",[0,0,0.3,"jiicickfkfmbmbnfnfqcqcpi hjmhriumusrwmyhwesenhj jimjpi mjlpnx hmgqhu qnrqqt"]],["","F",[3.3,0,0.2,"rjshugvhwjwlulrlnlmllnkqisgsdscq"],[-1.6,-0.1,0.35,"wmvjvjululumumtmtmtjtjskskrmrmpmpmojojnknknmnmmmmmkmjlikhkglgmhniniohpfqdpcocncldk"]]],[["m","F",[0,0,0.35,"bqbfbfbfbfofofofofoqoqoqoqbq oqojojojojtjtjtjtjwnwnwnwnxnxnxnxnxqxqxqxqoq pkskskskskununununpnpnpnpnpk hrgtetdrepgphr vrutstrrspupvr cjlj"]],["","F",[-1.7,2.5,0.2,"siqnmqhpdldghcmbqesi jhiihjgifh rhqipjnimh kkkm bsbxbxbxbxxxxxxxxxxs bsgrpsxs",["z",0.7,0.5,0.55,0.5],["z",1.9,-0.9,0.75,0.5],["z",3.4,-2.4,0.95,0.5]]]],[["m","R",[-0.8,-0.1,0.7,":btdsfshqipjolnmlnjoi xfqgqgsisiskskxf xfsi"]],["","F",[0,0,0.35,"fbtbtbtntnfnfnfb here hhmh nlninininipipipl ingx qnsx"]]],[["m","F",[0,0,0.25,"btbibioioisnsnwowowtwtbt hlhq fnkn njononononsn juiwgweugrirju uutwqwpuqrtruu gfjf edec ldmc"]],["","F",[0,0,0.3,"jhjbjbpbpbphphueuexjxjrmrmxpxpuuuuprprpxpxjxjxjrjreueubpbphmhmbjbjeeeejh mcofkjomkpotmw"]],["","F",[0.1,0,0.5,"jmjjlgneretfviwm mfmcobqbre oeob rgvgvgvlvltntnrlrlrg wmxmwnsnmoiqetbwcxgujqjm"]]],["sig",["","F",[-9,-4.2,0.4,"",["et al.",0,1,0.8,0.5]]]],[["","F",[0,0,0.35,"tfsdrcqboanblbkcjejgjhkjmkokpkpppvqxrysxtvtptf kdhbfcgfih sprprosp"]],["","F",[0,0,0.35,"hfjcncresiropsnvkwju hfgjhoju jtmppmoilhjjjmlnml"]]],[["","F",[0,0,0.4,"kmhwjvlxmn omrwpvnxmn shsisjskrlqlqmpnonnnmnlnknjnimilhlgkgjgighgggfgeheidicjbkblbmcnbobpbqcqdresesfsgsh qhpknllljkihjflenepfqh",["1",0,-1,0.75,0.5]]]],[["m","F",[0,0,0.3,"jeihfidgddfbicje wevhsiqgqdsbvcwe ihhljrmwprrlqhmgih kljliljkkl qlplolpkql nvmwlvmunv krbo ksbt jucx orxo osxt puwx"]],["","T",[-0.2,-5.4,0.45,"mbknnx lvnxnxnxnxou",["R2: clarify",-0.4,-10.8,0.8,0.5]]]],[["","F",[0,0.1,0.25,"bsbodlgikhohsivlxoxs bsxs mssk dnfo hjil mgmi rjql vnto"]],["","F",[0,0,0.35,"kbjcicibjakb eeiekeoepjpnmpjqgpenejee eihi elhl iqiriririrlrlrlrlrlq irivivivivlvlvlvlvlr ktjtjskt jvlxoyrxuu"]]],[["m","T",[0.1,-1.9,0.25,"cqcncnglglihihpgpgskskvlvlwowocq iqhsfseqfohoiq uptrrrqprntnup"],[0,0,0.4,"",["z",3,2.2,0.7,0.5],["z",4.5,0.2,0.95,0.5]]],["","F",[0,0,0.35,"axkb yxmb :mxmtlplmlile"]]],[["m","R",[-4.1,5,0.4,"hcgdfcgbhc qcpdpcpbqc gdhhikll pdphokll llkpmrorpt suswqxowouotqsstsu ruqvpvpuqtru"]],["","F",[-8.8,-4.6,0.4,"",["Rx",-1.4,1.4,1.15,0]]]]]',
  );

  /**
   * @typedef {{ kind: number, runs: Pt[][] }} Line
   * @typedef {{ anchor: string, mirror: boolean, min: number, parts: { lines: Line[], words: [string, number, number, number, number][] }[], pts: number[], rad: number } | { special: string }} Doodle
   */
  /**
   * Samples a polyline every 0.3 mm.
   * @param {Pt[]} run @param {(x: number, y: number) => void} out
   */
  const sample = (run, out) => {
    out(run[0][0], run[0][1]);
    for (let k = 1; k < run.length; k++) {
      const [x0, y0] = run[k - 1];
      const [x1, y1] = run[k];
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.3);
      for (let s = 1; s <= steps; s++) {
        out(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
      }
    }
  };
  /** @param {any[]} raw @returns {Doodle} */
  const prepare = (raw) => {
    if (typeof raw === 'string') return { special: raw };
    const [flags, anchor, ...parts] = raw;
    /** @type {number[]} */
    const pts = [];
    const words = parts.some((part) => part.length > 4);
    const doodle = {
      anchor,
      mirror: flags.includes('m'),
      min: words ? 0.6 : 0.5,
      pts,
      rad: 0,
      /** @type {{ lines: Line[], words: [string, number, number, number, number][] }[]} */
      parts: [],
    };
    for (const [ox, oy, u, strokes, ...texts] of parts) {
      /** @type {Line[]} */
      const lines = [];
      for (const word of strokes.split(' ').filter(Boolean)) {
        const kind = '.:'.indexOf(word[0]);
        const runs = runsOf(
          [...word.slice(kind < 0 ? 0 : 1)].map((c) => c.charCodeAt(0) - 97),
        ).map((run) =>
          run.map(
            ([a, b]) =>
              /** @type {Pt} */ ([ox + (a - 12) * u, oy + (b - 12) * u]),
          ),
        );
        lines.push({ kind, runs });
        for (const run of runs) sample(run, (x, y) => pts.push(x, y));
      }
      doodle.parts.push({ lines, words: texts });
      // Words are reserved as a box, at the biggest the hand writes.
      for (const [text, x, y, scale, align] of texts) {
        const h = 2.7 * scale;
        const w = measure(text, h) + h * 0.34;
        for (let bx = 0; bx <= w; bx += 0.4) {
          for (let by = -h - 0.3; by <= 0.5; by += 0.4) {
            pts.push(x - align * w + bx, y + by);
          }
        }
      }
    }
    for (let k = 0; k < pts.length; k += 2) {
      doodle.rad = Math.max(doodle.rad, Math.hypot(pts[k], pts[k + 1]));
    }
    return doodle;
  };
  const LIBRARY = DOODLES.map((/** @type {any[]} */ list) => list.map(prepare));

  /* ===== the paper's ink: an occupancy map ===== */
  const CELL = 0.5; // mm
  const CW = Math.ceil(W / CELL);
  const CH = Math.ceil(H / CELL);
  const TRACE = 1; // the printed wave: attached doodles may touch it
  const PRINT = 2; // labels, the pen, the paper's edge: nothing may
  /** What the paper has printed on it: the wave, and the edge. */
  const printed = new Uint8Array(CW * CH);
  /** What's printed now: those, and the labels as they sit on screen. */
  let fixed = printed;
  /** The pen's ink, a count a cell, from the doodles on the paper. */
  const ink = new Uint8Array(CW * CH);
  /**
   * @param {Uint8Array} map @param {number} x @param {number} y mm
   * @param {number} bit @param {number} [pad] cells
   */
  const stamp = (map, x, y, bit, pad = 1) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let dy = -pad; dy <= pad; dy++) {
      for (let dx = -pad; dx <= pad; dx++) {
        const px = cx + dx;
        const py = cy + dy;
        if (px >= 0 && px < CW && py >= 0 && py < CH) map[py * CW + px] |= bit;
      }
    }
  };
  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
  const segment = (x0, y0, x1, y1) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25);
    for (let s = 0; s <= steps; s++) {
      stamp(
        printed,
        x0 + ((x1 - x0) * s) / (steps || 1),
        y0 + ((y1 - y0) * s) / (steps || 1),
        TRACE,
      );
    }
  };
  /**
   * A hump from x0 up to its peak and down to x1, filled in.
   * @param {number} x0 @param {number} xp @param {number} x1 @param {number} y
   */
  const hump = (x0, xp, x1, y) => {
    for (let x = x0; x <= x1; x += 0.4) {
      const up = x < xp ? (x - x0) / (xp - x0) : (x1 - x) / (x1 - xp);
      segment(x, BASE - (BASE - y) * up, x, BASE);
    }
  };
  /** The trace through a beat, mm: the P wave, the QRS, and the T wave. */
  const waveLine = (/** @type {Geo} */ g) =>
    /** @type {Pt[]} */ ([
      [g.p, BASE],
      [g.pPeak, P_Y],
      [g.pEnd, BASE],
      [g.on, BASE],
      [g.on + (g.x - g.on) * 0.45, Q_Y],
      [g.x, TOP],
      [g.x + (g.off - g.x) * 0.4, S_Y],
      [g.off, BASE],
      [g.tStart, BASE],
      [g.tPeak, T_Y],
      [g.t, BASE],
    ]);
  segment(0, BASE, END, BASE);
  for (const g of geo) {
    hump(g.p, g.pPeak, g.pEnd, P_Y);
    hump(g.tStart, g.tPeak, g.t, T_Y);
    const [, , , a, b, c, d, e] = waveLine(g);
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, d],
      [d, e],
    ]) {
      segment(from[0], from[1], to[0], to[1]);
    }
  }
  // The strip opens on the T wave of the beat before it.
  for (let x = 0; x < Math.min(8, geo[0]?.p ?? 8); x += 0.4) {
    segment(x, T_Y, x, BASE);
  }
  for (let k = 0; k < CW; k++) {
    for (const row of [0, 1, CH - 2, CH - 1]) printed[row * CW + k] |= PRINT;
  }
  for (let k = 0; k < CH; k++) {
    for (const col of [0, 1, CW - 2, CW - 1]) printed[k * CW + col] |= PRINT;
  }
  /** Reads the labels and the pen dot off the screen into the map. */
  const printedNow = () => {
    const paper = strip.getBoundingClientRect();
    fixed = printed;
    if (!paper.width) return;
    fixed = printed.slice();
    const k = W / paper.width;
    for (const el of strip.querySelectorAll(
      '.strip-print, .strip-tick, .strip-pen-dot',
    )) {
      const r = el.getBoundingClientRect();
      // With a little clearance, so doodles don't crowd them.
      const x0 = (r.left - paper.left) * k - 0.5;
      const x1 = (r.right - paper.left) * k + 0.5;
      const y0 = (r.top - paper.top) * k - 0.5;
      const y1 = (r.bottom - paper.top) * k + 0.5;
      for (let y = y0; y <= y1; y += CELL) {
        for (let x = x0; x <= x1; x += CELL) stamp(fixed, x, y, PRINT, 0);
      }
    }
  };

  /**
   * The cells a note's ink covers, `pad` cells wider.
   * @param {Note} n @param {number} pad
   */
  const cellsOf = (n, pad) => {
    /** @type {Set<number>} */
    const cells = new Set();
    /** @param {number} x @param {number} y */
    const add = (x, y) => {
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(y / CELL);
      for (let dy = -pad; dy <= pad; dy++) {
        for (let dx = -pad; dx <= pad; dx++) {
          const px = cx + dx;
          const py = cy + dy;
          if (px >= 0 && px < CW && py >= 0 && py < CH) cells.add(py * CW + px);
        }
      }
    };
    for (const s of n.strokes) for (const run of s.runs) sample(run, add);
    for (const b of n.text) {
      for (let y = b.y0; y <= b.y1; y += CELL) {
        for (let x = b.x0; x <= b.x1; x += CELL) add(x, y);
      }
    }
    return cells;
  };
  /**
   * Whether a cell is free of ink and print. `by` is where the trace may be
   * touched: nowhere, a disk [x, y, radius], or everywhere (true).
   * @typedef {true | [number, number, number] | null} Touch
   * @param {number} c @param {Touch} by
   */
  const taken = (c, by) => {
    if (ink[c]) return true;
    const bits = fixed[c];
    if (!bits) return false;
    if (bits & PRINT) return true;
    if (by === true) return false;
    if (!by) return true;
    const x = ((c % CW) + 0.5) * CELL;
    const y = (Math.floor(c / CW) + 0.5) * CELL;
    return Math.hypot(x - by[0], y - by[1]) > by[2];
  };
  /** @param {Note} n @param {Touch} by */
  const clear = (n, by) => {
    for (const stroke of n.strokes) {
      for (const run of stroke.runs) {
        for (const [x, y] of run) {
          if (x < 1 || x > W - 1 || y < 1 || y > H - 1) return false;
        }
      }
    }
    for (const c of cellsOf(n, 0)) if (taken(c, by)) return false;
    return true;
  };

  /**
   * Where and how a doodle sits: its center, size, turn and side.
   * @typedef {{ x: number, y: number, s: number, r: number, m: number, c: number, n: number }} Frame
   * @param {number} x @param {number} y @param {number} s @param {number} r @param {number} m
   * @returns {Frame}
   */
  const frame = (x, y, s, r, m) => ({
    x,
    y,
    s,
    r,
    m,
    c: Math.cos(r),
    n: Math.sin(r),
  });
  /** @param {Frame} f @param {number} px @param {number} py @returns {Pt} */
  const at = (f, px, py) => {
    const x = px * f.m * f.s;
    const y = py * f.s;
    return [f.x + x * f.c - y * f.n, f.y + x * f.n + y * f.c];
  };
  /**
   * Whether a doodle at this frame fits: every sample of its ink lands on a
   * free cell.
   * @param {Extract<Doodle, { pts: number[] }>} d @param {Frame} f @param {Touch} by
   */
  const fits = (d, f, by) => {
    const { pts } = d;
    for (let k = 0; k < pts.length; k += 2) {
      const [x, y] = at(f, pts[k], pts[k + 1]);
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(y / CELL);
      if (cx < 0 || cx >= CW || cy < 0 || cy >= CH) return false;
      if (taken(cy * CW + cx, by)) return false;
    }
    return true;
  };

  /**
   * One doodle's pen strokes, from its data: loops left open or run past
   * their start, corners overshot, now and then a line gone over twice.
   * @param {Extract<Doodle, { pts: number[] }>} d @param {Frame} f @param {Hand} by
   */
  const draws = (d, f, by) => {
    const n = note();
    const turned = { ...by, tilt: by.tilt + f.r };
    for (const { lines, words } of d.parts) {
      for (const { kind, runs } of lines) {
        const moved = runs.map((run) => run.map(([x, y]) => at(f, x, y)));
        if (kind >= 0) {
          // Dots and dashes along the line.
          const pts = moved.flat();
          pts.forEach(([x, y], j) => {
            const [qx, qy] = pts[j + 1] ?? pts[j - 1];
            const sign = pts[j + 1] ? 1 : -1;
            const run = Math.hypot(qx - x, qy - y) || 1;
            const len = (kind ? rnd(0.45, 0.65) : rnd(0.12, 0.2)) * sign;
            draw(
              n,
              [
                [
                  [x, y],
                  [x + ((qx - x) / run) * len, y + ((qy - y) / run) * len],
                ],
              ],
              0.03,
            );
          });
          continue;
        }
        const one = moved[0];
        const [a, z] = [one[0], one[one.length - 1]];
        if (
          moved.length === 1 &&
          one.length > 5 &&
          a[0] === z[0] &&
          a[1] === z[1]
        ) {
          // A loop that doesn't quite close, or goes past where it began.
          const p = one[one.length - 2];
          one[one.length - 1] = chance(0.5)
            ? [(p[0] + a[0]) / 2, (p[1] + a[1]) / 2]
            : [
                a[0] + (one[1][0] - a[0]) * 0.5,
                a[1] + (one[1][1] - a[1]) * 0.5,
              ];
          if (one[one.length - 1][0] === p[0]) one.pop();
        }
        draw(n, moved, 0.1);
        // A corner now and then overshot.
        for (let j = 0; j < moved.length - 1; j++) {
          const run = moved[j];
          const [px, py] = run[run.length - 2] ?? run[0];
          const [cx, cy] = run[run.length - 1];
          const long = Math.hypot(cx - px, cy - py);
          if (long > 0.5 && chance(0.3)) {
            const over = rnd(0.15, 0.35) / long;
            n.strokes.push(
              stroke(
                [
                  [
                    [cx, cy],
                    [cx + (cx - px) * over, cy + (cy - py) * over],
                  ],
                ],
                false,
              ),
            );
          }
        }
      }
      for (const [text, x, y, scale, align] of words) {
        const [wx, wy] = at(f, x, y);
        write(
          n,
          text,
          wx,
          wy,
          turned,
          f.m < 0 ? 1 - align : align,
          scale * f.s,
        );
      }
    }
    if (chance(0.12)) {
      // The longest line, gone over again.
      const lines = n.strokes.filter((s) => !s.text && s.runs[0].length > 3);
      const longest = lines.sort((p, q) => q.length - p.length)[0];
      if (longest) {
        const [jx, jy] = [rnd(-0.14, 0.14), rnd(-0.14, 0.14)];
        n.strokes.push(
          stroke(
            longest.runs.map((run) => run.map(([x, y]) => [x + jx, y + jy])),
            false,
          ),
        );
      }
    }
    return n;
  };

  /* ===== scribbles: what a bored pen draws when the doodles are used up ===== */
  /** @param {Pt[]} p corners at every point */
  const sharp = (p) =>
    p.flatMap((q, k) => (k === 0 || k === p.length - 1 ? [q] : [q, q]));
  /**
   * Each is drawn about (cx, cy), k times its usual size.
   * @type {Record<string, (n: Note, cx: number, cy: number, k: number) => void>}
   */
  const SCRIBBLES = {
    loops: (n, cx, cy, k) => {
      const turns = rnd(2.3, 3.2);
      const [w, h] = [rnd(1.0, 1.3) * k, rnd(1.1, 1.5) * k];
      /** @type {Pt[]} */
      const pts = [];
      for (let t = 0; t <= turns * 2 * Math.PI; t += Math.PI / 6) {
        pts.push([
          cx - turns * 1.4 * k + 0.45 * k * t - w * Math.sin(t),
          cy - h * Math.cos(t) + t * rnd(0, 0.01),
        ]);
      }
      draw(n, [pts], 0.05);
    },
    spiral: (n, cx, cy, k) => {
      const turns = rnd(2.6, 3.4);
      const r = rnd(1.7, 2.2) * k;
      const spin = rnd(0, 6.3);
      /** @type {Pt[]} */
      const pts = [];
      for (let u = 0; u <= 1; u += 1 / (turns * 14)) {
        const a = spin + u * turns * 6.283;
        pts.push([
          cx + (0.15 + r * u) * Math.cos(a),
          cy + (0.15 + r * u) * 0.9 * Math.sin(a),
        ]);
      }
      draw(n, [pts], 0.04);
    },
    hatch: (n, cx, cy, k) => {
      const [w, h, tilt] = [
        rnd(3.4, 4.4) * k,
        rnd(2.4, 3.2) * k,
        rnd(-0.5, 0.5),
      ];
      const rows = Math.round(rnd(9, 12));
      /** @type {Pt[]} */
      const pts = [];
      for (let j = 0; j <= rows; j++) {
        pts.push([
          cx - w / 2 + (w * j) / rows + (j % 2 ? tilt : -tilt) + rnd(-0.1, 0.1),
          cy + (j % 2 ? h / 2 : -h / 2) + rnd(-0.2, 0.2),
        ]);
      }
      draw(n, [sharp(pts)], 0.05);
    },
    zigzag: (n, cx, cy, k) => {
      const rows = Math.round(rnd(7, 10));
      /** @type {Pt[]} */
      const pts = [];
      for (let j = 0; j <= rows; j++) {
        pts.push([
          cx + (j - rows / 2) * 0.85 * k + rnd(-0.1, 0.1),
          cy + (j % 2 ? 1 : -1) * rnd(0.8, 1.3) * k,
        ]);
      }
      draw(n, [sharp(pts)], 0.04);
    },
  };
  /**
   * The pen goes over a beat's wave again, a little off, as if tracing it.
   * @param {Geo} g
   */
  const retrace = (g) => {
    const n = note();
    const line = waveLine(g);
    const [x0, x1] = [g.pPeak - 2, g.tPeak + 3.2];
    /** @type {Pt[]} */
    const pts = [];
    let drift = 0;
    const [ox, oy] = [rnd(-0.1, 0.35), rnd(-0.1, 0.35)];
    for (let j = 1; j < line.length; j++) {
      const [ax, ay] = line[j - 1];
      const [bx, by] = line[j];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.55));
      for (let s = 0; s < steps; s++) {
        const x = ax + ((bx - ax) * s) / steps;
        if (x < x0 || x > x1) continue;
        drift += rnd(-0.07, 0.07);
        pts.push([
          x + ox + drift * 0.5,
          ay + ((by - ay) * s) / steps + oy + drift,
        ]);
      }
    }
    if (pts.length > 3) draw(n, [pts], 0.06);
    return n;
  };

  /* ===== the doodles that are drawn by code ===== */
  /**
   * A significance bracket over this beat's R peak and the next, "*" on top.
   * @param {number} i @param {Hand} by
   */
  const bracket = (i, by) => {
    const n = note();
    const a = geo[i].x;
    const b = (geo[i + 1] ?? { x: a + 14 }).x;
    const y = TOP - rnd(1.7, 3.1);
    draw(
      n,
      [
        [
          [a, y + 1],
          [a, y],
        ],
        [
          [a, y],
          [b, y],
        ],
        [
          [b, y],
          [b, y + 1],
        ],
      ],
      0.08,
    );
    write(n, '*', (a + b) / 2, y - 0.3, by, 0.5, 0.9);
    return n;
  };
  /**
   * A ball kicked off this beat's T wave to the next beat's R peak: a dotted
   * arc, a ball (outlined, with its seams) part of the way along.
   * @param {number} i
   */
  const kick = (i) => {
    const nx = geo[i + 1];
    if (!nx) return null;
    const n = note();
    const [x0, y0] = [geo[i].tPeak + 0.3, T_Y - 0.9];
    const [x1, y1] = [nx.x - 0.9, TOP + 0.3];
    const lift = rnd(20, 34);
    /** @param {number} t @returns {Pt} */
    const along = (t) => [
      x0 + (x1 - x0) * t,
      y0 * (1 - t) + y1 * t - lift * t * (1 - t),
    ];
    const t0 = rnd(0.42, 0.6);
    for (let k = 0; k <= 20; k++) {
      const t = k / 20;
      if (Math.abs(t - t0) < 0.09) continue;
      const [x, y] = along(t);
      const [qx, qy] = along(t + 0.01);
      const run = Math.hypot(qx - x, qy - y);
      const len = rnd(0.12, 0.2);
      draw(
        n,
        [
          [
            [x, y],
            [x + ((qx - x) / run) * len, y + ((qy - y) / run) * len],
          ],
        ],
        0.03,
      );
    }
    const [bx, by] = along(t0);
    const turn = rnd(-0.5, 0.2);
    const k = rnd(0.85, 1.15);
    /** @param {number} px @param {number} py @returns {Pt} */
    const rot = (px, py) => [
      bx + (px * Math.cos(turn) - py * Math.sin(turn)) * k,
      by + (px * Math.sin(turn) + py * Math.cos(turn)) * k,
    ];
    /** @type {Pt[]} */
    const outline = [];
    for (let j = 0; j <= 14; j++) {
      const t = (j / 14) * 2 * Math.PI;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      outline.push(
        rot(
          1.8 * Math.sign(c) * Math.abs(c) ** 0.7,
          1.05 * Math.sign(s) * Math.abs(s) ** 0.9,
        ),
      );
    }
    draw(n, [outline], 0.04);
    for (const [ax, ay, cx, cy] of [
      [-1.2, 0, 1.2, 0],
      [-0.3, -0.4, -0.3, 0.4],
      [0.4, -0.45, 0.4, 0.45],
    ]) {
      draw(n, [[rot(ax, ay), rot(cx, cy)]], 0.03);
    }
    return n;
  };
  /**
   * "lupus?", struck through.
   * @param {Frame} f @param {Hand} by
   */
  const lupus = (f, by) => {
    const n = note();
    const h = by.h * 0.9 * f.s;
    write(
      n,
      'lupus?',
      f.x,
      f.y + h / 2,
      { ...by, tilt: by.tilt + f.r },
      0.5,
      0.9 * f.s,
    );
    const { x0, x1, y0, y1 } = n.text[0];
    const mid = (y0 + y1) / 2;
    draw(
      n,
      [
        [
          [x0 + 0.4, mid + 0.3 + rnd(-0.2, 0.2)],
          [x1 - 0.4, mid - 0.3 + rnd(-0.2, 0.2)],
        ],
      ],
      0.05,
    );
    return n;
  };

  /* ===== placing ===== */
  /** @type {{ el: Element, cells: Set<number> }[]} */
  let marks = [];
  /** What each beat has left to doodle, and how often it's been clicked. */
  /** @type {number[][]} */
  let queues = [];
  /** @type {number[]} */
  let clicks = [];
  /** A fresh sheet: nothing on it, every beat's doodles to come. */
  const reset = () => {
    marks = [];
    queues = [];
    clicks = [];
    ink.fill(0);
  };

  const layer = () => {
    let notes = svg.querySelector('.strip-notes');
    if (!notes) {
      notes = document.createElementNS(NS, 'g');
      notes.setAttribute('class', 'strip-notes');
      svg.insertBefore(notes, pen);
    }
    return notes;
  };
  const written = () => [...svg.querySelectorAll('.strip-note')];

  /**
   * Puts a note on the paper, wet, written stroke by stroke, and fills its
   * cells.
   * @param {Note} n @param {number} i @param {string} id @param {Hand} by
   */
  const put = (n, i, id, by) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'strip-note strip-note--wet');
    g.setAttribute('stroke-width', f2(by.width));
    g.setAttribute('data-beat', String(i));
    g.setAttribute('data-doodle', id);
    let at = 0;
    for (const s of n.strokes) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', s.d);
      path.setAttribute('pathLength', '1');
      g.append(path);
      if (reduced.matches) continue;
      const duration = Math.max(
        45,
        (s.length / by.speed) * 1000 * rnd(0.75, 1.3),
      );
      path.animate(
        [
          { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 },
          {
            strokeDasharray: '1 1',
            strokeDashoffset: 1,
            opacity: 1,
            offset: 0.001,
          },
          { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1 },
        ],
        {
          duration,
          delay: at,
          fill: 'backwards',
          easing: 'cubic-bezier(0.3, 0, 0.6, 1)',
        },
      );
      // The pen lifts between strokes, longer between figure and words.
      at += duration + (s.text ? rnd(40, 90) : rnd(90, 160));
    }
    layer().append(g);
    const cells = cellsOf(n, 1);
    for (const c of cells) if (ink[c] < 255) ink[c]++;
    marks.push({ el: g, cells });
  };
  /** @param {number} v */
  const f2 = (v) => String(Math.round(v * 100) / 100);

  /** The oldest doodle gives way: it fades, and its cells are free. */
  const evict = () => {
    const old = marks.shift();
    if (!old) return false;
    for (const c of old.cells) if (ink[c]) ink[c]--;
    old.el.classList.add('strip-note--out');
    if (reduced.matches) old.el.remove();
    else {
      old.el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 700,
        fill: 'forwards',
      }).onfinish = () => old.el.remove();
    }
    return true;
  };

  /**
   * Where a free doodle goes: sizes from a big one (1.3 at most) down to
   * `min`, each tried at spots around the click (nearest that fits wins,
   * with a little chance in it), then, if nothing near fits, further out.
   * @template T
   * @param {number} cx @param {number} cy
   * @param {(f: Frame) => T | null | false} test
   * @param {{ min: number, turn: number, mirror: boolean }} how
   */
  const search = (cx, cy, test, { min, turn, mirror }) => {
    /** @type {number[]} */
    const sizes = [];
    for (let s = rnd(0.8, 1.3); s > min; s *= 0.86) sizes.push(s);
    sizes.push(min);
    /** @param {number} s @param {number} from @param {number} reach @param {number} tries */
    const sweep = (s, from, reach, tries) => {
      /** @type {{ f: Frame, got: T, score: number } | null} */
      let best = null;
      for (let k = 0; k < tries; k++) {
        const r = from + reach * Math.random() ** 1.5;
        const a = rnd(0, 2 * Math.PI);
        const f = frame(
          cx + r * Math.cos(a),
          cy + r * Math.sin(a),
          s,
          rnd(-turn, turn),
          mirror && chance(0.5) ? -1 : 1,
        );
        const score = r + rnd(0, 1.5);
        if (best && score >= best.score) continue;
        const got = test(f);
        if (got) best = { f, got, score };
      }
      return best;
    };
    for (const s of sizes) {
      const near = sweep(s, 0, 11, 40);
      if (near) return near;
    }
    for (const s of sizes.slice(-3)) {
      const far = sweep(s, 11, W, 160);
      if (far) return far;
    }
    return null;
  };

  /**
   * Finishes a free note: when it landed more than about a beat from the
   * click, a quick arrow back toward it (if there's room), then puts it.
   * @param {Note} n @param {number} i @param {string} id @param {Hand} by
   * @param {number} cx @param {number} cy where it was clicked
   */
  const settle = (n, i, id, by, cx, cy) => {
    const pts = n.strokes.flatMap((s) => s.runs.flat());
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const rad =
      Math.hypot(
        Math.max(...xs) - Math.min(...xs),
        Math.max(...ys) - Math.min(...ys),
      ) / 2;
    const away = Math.hypot(cx - mx, cy - my);
    if (away > 15) {
      const [ux, uy] = [(cx - mx) / away, (cy - my) / away];
      const long = Math.min(4.5, away - rad - 1.5);
      if (long > 2) {
        const a = note();
        const [sx, sy] = [mx + ux * (rad + 1), my + uy * (rad + 1)];
        arrow(a, sx, sy, sx + ux * long, sy + uy * long);
        if (clear(a, null)) n.strokes.push(...a.strokes);
      }
    }
    put(n, i, id, by);
  };

  /**
   * A doodle that belongs to the trace: its hook kept, its side, size and
   * tilt varied until one fits where the pen can reach.
   * @param {number} i @param {number} d
   */
  const attach = (i, d) => {
    const doodle = LIBRARY[i][d];
    const g = geo[i];
    const by = hand();
    if ('special' in doodle) {
      if (doodle.special === 'kick') {
        for (let k = 0; k < 6; k++) {
          const n = kick(i);
          if (n && clear(n, true)) {
            put(n, i, String(d), by);
            return true;
          }
        }
      } else {
        for (let k = 0; k < 6; k++) {
          const n = bracket(i, by);
          if (clear(n, null)) {
            put(n, i, String(d), by);
            return true;
          }
        }
      }
      return false;
    }
    const [ax, ay] = doodle.anchor === 'T' ? [g.tPeak, T_Y] : [g.x, TOP];
    for (let k = 0; k < 14; k++) {
      const f = frame(
        ax,
        ay,
        rnd(0.85, 1.15),
        rnd(-0.1, 0.1),
        doodle.mirror && chance(0.5) ? -1 : 1,
      );
      if (fits(doodle, f, [ax, ay, 2.8])) {
        put(draws(doodle, f, by), i, String(d), by);
        return true;
      }
    }
    return false;
  };
  /**
   * A free doodle, near the click, as big as fits; the oldest give way if
   * nothing does.
   * @param {number} i @param {number} d @param {number} cx @param {number} cy
   */
  const free = (i, d, cx, cy) => {
    const doodle = /** @type {Extract<Doodle, { pts: number[] }>} */ (
      LIBRARY[i][d]
    );
    for (;;) {
      const got = search(cx, cy, (f) => fits(doodle, f, null), {
        min: doodle.min,
        turn: 0.26,
        mirror: doodle.mirror,
      });
      if (got) {
        const by = hand();
        settle(draws(doodle, got.f, by), i, String(d), by, cx, cy);
        return true;
      }
      if (!evict()) return false;
    }
  };
  /**
   * A made-up note, wherever it fits near the click.
   * @param {number} i @param {string} id @param {number} cx @param {number} cy
   * @param {(f: Frame, by: Hand) => Note} make
   */
  const idle = (i, id, cx, cy, make) => {
    for (;;) {
      const by = hand();
      const got = search(
        cx,
        cy,
        (f) => {
          const n = make(f, by);
          return clear(n, null) && n;
        },
        { min: 0.55, turn: 0.2, mirror: false },
      );
      if (got) return settle(got.got, i, id, by, cx, cy), true;
      if (!evict()) return false;
    }
  };
  /**
   * An idle scribble: loops, a spiral, hatching, a zigzag, or the wave retraced.
   * @param {number} i @param {number} cx @param {number} cy
   */
  const scribble = (i, cx, cy) => {
    for (const kind of shuffled([...Object.keys(SCRIBBLES), 'retrace'])) {
      if (kind === 'retrace') {
        for (let k = 0; k < 4; k++) {
          const n = retrace(geo[i]);
          if (n.strokes.length && clear(n, true)) {
            put(n, i, 's', hand());
            return;
          }
        }
      } else if (
        idle(i, 's', cx, cy, (f) => {
          const n = note();
          SCRIBBLES[kind](n, f.x, f.y, f.s);
          return n;
        })
      ) {
        return;
      }
    }
  };

  /**
   * Doodles on beat i where the click landed (mm).
   * @param {number} i @param {number} cx @param {number} cy
   */
  const mark = (i, cx, cy) => {
    // A fresh sheet (the old one was torn off): every beat starts over.
    if (!svg.querySelector('.strip-notes')) reset();
    printedNow();
    clicks[i] = (clicks[i] ?? 0) + 1;
    const queue = (queues[i] ??= shuffled(
      LIBRARY[i].map((/** @type {unknown} */ _, /** @type {number} */ d) => d),
    ));
    // Now and then, not the first thing on a beat, a doubt (it's no doodle).
    if (clicks[i] > 1 && chance(1 / 12)) {
      const done = idle(i, '?', cx, cy, (f, by) => lupus(f, by));
      if (done) return;
    }
    for (const [j, d] of queue.entries()) {
      const doodle = LIBRARY[i][d];
      const ok =
        'special' in doodle || doodle.anchor !== 'F'
          ? attach(i, d)
          : free(i, d, cx, cy);
      if (ok) {
        queue.splice(j, 1);
        return;
      }
    }
    scribble(i, cx, cy);
  };

  // Holding another beat, or none, dries what the last hold wrote.
  strip.addEventListener('strip:held', () => {
    for (const el of written()) el.classList.remove('strip-note--wet');
  });
  // strip.js has already held the clicked beat. A keyboard click (detail 0)
  // has no point on the paper: any point of the beat will do. The paper is
  // measured as it is on screen, so a phone's sideways scroll doesn't matter.
  strip.addEventListener('click', (event) => {
    const i = beats.indexOf(/** @type {HTMLElement} */ (event.target));
    if (i < 0 || !beats[i].classList.contains('strip-beat--held')) return;
    const paper = strip.getBoundingClientRect();
    if (event.detail === 0 || !paper.width) {
      mark(i, rnd(geo[i].p, geo[i].t), rnd(4, H - 4));
      return;
    }
    mark(
      i,
      ((event.clientX - paper.left) / paper.width) * W,
      ((event.clientY - paper.top) / paper.height) * H,
    );
  });
}
startMarks();
