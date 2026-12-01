// @ts-check
/*
 * Pen marks. Every click on the strip marks up the beat it holds, the way a
 * reader marks up a printout: a wave circled or named, an interval
 * bracketed and measured, the rate worked out. Where the click lands picks
 * what gets marked (the P wave, the QRS, the T wave, or above the peaks for
 * the rhythm); which mark, where it fits, and the hand that writes it
 * change every time. Every number is measured from the trace (the build's
 * landmarks on each beat, data-waves), so the notes are true.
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
  const MM_PER_SECOND = 25;
  /** Notes the paper holds before the oldest gives way. */
  const MOST = 40;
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
  /** @template T @param {T[]} list @returns {T} */
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /**
   * @typedef {[number, number]} Pt
   * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box
   * @typedef {{ d: string, length: number, text: boolean }} Stroke
   * @typedef {{ strokes: Stroke[], text: Box[], figure: Box[], says: string[] }} Note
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
      0: 'kdgacdakcrgukrmkleibfb',
      1: 'cegagagu',
      2: 'bfebialdkibubumt',
      3: 'bcgakckgfjfjkllpiteuas',
      4: 'iaananmn jgiu',
      5: 'cabjbjgikklpiteuas cala',
      6: 'kbfdbkbqfuksloikekbo',
      7: 'abmamahjeu',
      8: 'kdgacccggjkmlqhuctbpfkjhkdha',
      9: 'kggjcibefajblfkmiu',
      '.': 'btcu',
      '/': 'iabu',
      '≈': 'ajchfiikli aocmfnipln',
      H: 'babu lalu bklk',
      P: 'babu bbhaldkifkbk',
      Q: 'hacdakcrhumrokmdhafb jopv',
      R: 'babu bbhaldkifkbkbkflmu',
      S: 'kdgacbbffjkmlqhubs',
      T: 'abna hagu',
      b: 'cabubucogjjlkqgubt',
      m: 'bibubucleigjhuhuilkimjnu',
      p: 'cibz ckgijkjpfscr',
      s: 'ikeibkcngpiseuat',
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
  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
  const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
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
    return { d, length, text };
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
  const note = () => ({ strokes: [], text: [], figure: [], says: [] });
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
    n.figure.push(boxOf(drawn.flat()));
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
    n.says.push(str);
  };

  /**
   * A loop around a wave: once round or not quite (loop), twice (double),
   * with a tail flicked off the end (lasso), or bumpy like a cloud
   * (scallop). Where it starts, its tilt and its wobble change every time.
   * @param {Note} n @param {number} cx @param {number} cy @param {number} rx @param {number} ry
   * @param {string} style
   */
  const loop = (n, cx, cy, rx, ry, style) => {
    let turns = chance(0.25) ? rnd(0.84, 0.95) : rnd(1.05, 1.3);
    if (style === 'double') turns = rnd(1.75, 2.25);
    if (style === 'lasso' || style === 'scallop') turns = rnd(1, 1.12);
    const way = chance(0.8) ? -1 : 1; // mostly anticlockwise
    const start = rnd(0, 2 * Math.PI);
    const tilt = rnd(-0.35, 0.35);
    const drift =
      style === 'double'
        ? rnd(0.18, 0.32) * (chance(0.5) ? -1 : 1)
        : rnd(-0.18, 0.18);
    const wobble = [rnd(0, 6.3), rnd(0, 6.3)];
    const bumps = style === 'scallop' ? Math.round(rnd(6, 9)) : 0;
    const steps = Math.ceil(turns * (bumps ? 72 : 32));
    /** @type {Pt[]} */
    const points = [];
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const a = start + way * u * turns * 2 * Math.PI;
      const r =
        1 +
        drift * u +
        0.06 * Math.sin(2 * a + wobble[0]) +
        0.045 * Math.sin(3 * a + wobble[1]) +
        (bumps ? 0.13 * Math.abs(Math.sin((bumps * a) / 2)) : 0);
      const ex = rx * r * Math.cos(a);
      const ey = ry * r * Math.sin(a);
      points.push([
        cx + ex * Math.cos(tilt) - ey * Math.sin(tilt),
        cy + ex * Math.sin(tilt) + ey * Math.cos(tilt),
      ]);
    }
    if (style === 'lasso') {
      const [ex, ey] = points[points.length - 1];
      const d = Math.hypot(ex - cx, ey - cy) || 1;
      const [ux, uy] = [(ex - cx) / d, (ey - cy) / d];
      const long = rnd(0.9, 1.7);
      const curl = rnd(-0.3, 0.3);
      points.push(
        [ex + ux * long * 0.5 - uy * curl, ey + uy * long * 0.5 + ux * curl],
        [ex + ux * long, ey + uy * long],
      );
    }
    draw(n, [points], 0.03);
  };
  /**
   * A rough box: soft corners, a little crooked, closing past its start.
   * @param {Note} n @param {number} cx @param {number} cy @param {number} rx @param {number} ry
   */
  const boxed = (n, cx, cy, rx, ry) => {
    const w = rx * rnd(0.95, 1.1);
    const h = ry * rnd(0.85, 1);
    /** @type {Pt[]} */
    const corners = [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h],
    ];
    if (chance(0.5)) corners.reverse();
    const first = Math.floor(Math.random() * 4);
    const tilt = rnd(-0.12, 0.12);
    const off = () => rnd(-0.18, 0.18);
    /** @type {Pt[]} */
    const points = [];
    for (let j = 0; j < 5; j++) {
      const [ax, ay] = corners[(first + j) % 4];
      const [bx, by] = corners[(first + j + 1) % 4];
      points.push([
        ax + (bx - ax) * 0.14 + off(),
        ay + (by - ay) * 0.14 + off(),
      ]);
      // The last edge only part way: past where it started.
      const far = j < 4 ? 0.86 : rnd(0.3, 0.5);
      points.push([ax + (bx - ax) * far + off(), ay + (by - ay) * far + off()]);
    }
    draw(n, [
      points.map(([x, y]) => [
        cx + x * Math.cos(tilt) - y * Math.sin(tilt),
        cy + x * Math.sin(tilt) + y * Math.cos(tilt),
      ]),
    ]);
  };
  /**
   * A wave set off between parentheses.
   * @param {Note} n @param {number} cx @param {number} cy @param {number} rx @param {number} ry
   */
  const parens = (n, cx, cy, rx, ry) => {
    for (const side of [-1, 1]) {
      const x = cx + side * rx * rnd(0.8, 1);
      draw(n, [
        [
          [x, cy - ry * rnd(0.85, 1)],
          [x + side * rnd(0.35, 0.6) * rx, cy + rnd(-0.2, 0.2)],
          [x, cy + ry * rnd(0.85, 1)],
        ],
      ]);
    }
  };
  /**
   * Something drawn around a wave, a different way each time.
   * @param {Note} n @param {number} cx @param {number} cy @param {number} rx @param {number} ry
   */
  const ring = (n, cx, cy, rx, ry) => {
    const style = pick([
      'loop',
      'loop',
      'double',
      'lasso',
      'scallop',
      'box',
      'parens',
    ]);
    if (style === 'box') boxed(n, cx, cy, rx, ry);
    else if (style === 'parens') parens(n, cx, cy, rx, ry);
    else loop(n, cx, cy, rx, ry, style);
  };
  /**
   * A small asterisk, as a reader marks out each P wave.
   * @param {Note} n @param {number} x @param {number} y @param {number} size
   */
  const asterisk = (n, x, y, size) => {
    const spin = rnd(0, Math.PI);
    for (let k = 0; k < 3; k++) {
      const a = spin + (k * Math.PI) / 3 + rnd(-0.15, 0.15);
      const [dx, dy] = [Math.cos(a) * size, Math.sin(a) * size];
      draw(
        n,
        [
          [
            [x - dx, y - dy],
            [x + dx, y + dy],
          ],
        ],
        0.05,
      );
    }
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
  /**
   * An interval bracketed on the line y, its ends turned toward the wave
   * (toward -1 up, 1 down): a cup, two measuring lines, or arrows.
   * @param {Note} n @param {number} x0 @param {number} x1 @param {number} y @param {number} toward
   * @returns {number} how far it reaches away from the wave
   */
  const bracket = (n, x0, x1, y, toward) => {
    const end = rnd(0.7, 1.2);
    const rise = rnd(-0.2, 0.2);
    /** @type {Pt} */
    const a = [x0, y];
    /** @type {Pt} */
    const b = [x1, y + rise];
    // Measuring lines only from below, where they reach up to the trace.
    const styles = ['cup'];
    if (toward < 0) styles.push('lines');
    if (x1 - x0 >= 3) styles.push('arrows');
    const style = pick(styles);
    if (style === 'cup') {
      draw(n, [
        [[x0 + rnd(-0.15, 0.15), y + toward * end], a],
        [a, b],
        [b, [x1 + rnd(-0.15, 0.15), y + rise + toward * end]],
      ]);
      return 0.2;
    }
    if (style === 'lines') {
      for (const [x, at] of [
        [x0, y],
        [x1, y + rise],
      ]) {
        draw(n, [
          [
            [x + rnd(-0.15, 0.15), BASE + rnd(0.5, 0.9)],
            [x, at + 0.5],
          ],
        ]);
      }
      return 0.6;
    }
    for (const [x, at] of [
      [x0, y],
      [x1, y + rise],
    ]) {
      draw(n, [
        [
          [x, at - 0.8],
          [x + rnd(-0.1, 0.1), at + 0.8],
        ],
      ]);
    }
    const head = rnd(0.5, 0.7);
    draw(n, [[a, b]]);
    draw(n, [
      [[x0 + head, y - head * 0.6], a],
      [a, [x0 + head, y + head * 0.6]],
    ]);
    draw(n, [
      [[x1 - head, y + rise - head * 0.6], b],
      [b, [x1 - head, y + rise + head * 0.6]],
    ]);
    return 0.9;
  };
  /**
   * Ticks at two R peaks' x, from the line y away from the trace (toward
   * -1 up, 1 down), joined or not: how a reader lays out an RR interval.
   * @param {Note} n @param {number} xa @param {number} xb @param {number} y @param {number} toward
   * @returns {number} the far edge
   */
  const ticks = (n, xa, xb, y, toward) => {
    const long = rnd(1, 1.5);
    for (const x of [xa, xb]) {
      draw(n, [
        [
          [x, y],
          [x + rnd(-0.1, 0.1), y + toward * long],
        ],
      ]);
    }
    const mid = y + toward * long * rnd(0.45, 0.65);
    const join = pick(['line', 'arc']);
    if (join === 'line') {
      draw(n, [
        [
          [xa, mid],
          [xb, mid + rnd(-0.2, 0.2)],
        ],
      ]);
    }
    const bulge = join === 'arc' ? rnd(0.8, 1.3) : 0;
    if (join === 'arc') {
      draw(n, [
        [
          [xa, mid],
          [(xa + xb) / 2, mid + toward * bulge],
          [xb, mid],
        ],
      ]);
    }
    return y + toward * Math.max(long, long * 0.55 + bulge);
  };

  /** @param {number} mm @returns {string} seconds, as 0.16 */
  const sec = (mm) => (mm / MM_PER_SECOND).toFixed(2);
  /**
   * An interval as a reader jots it: 0.16, .16, PR .16, PR 0.16 or 0.16s.
   * @param {string} name @param {number} mm
   */
  const jot = (name, mm) => {
    const v = sec(mm);
    return pick([
      v,
      v.slice(1),
      `${name} ${v.slice(1)}`,
      `${name} ${v}`,
      `${v}s`,
    ]);
  };
  /**
   * One note made each way.
   * @template T @param {T[]} ways @param {(way: T, n: Note) => void} make
   */
  const each = (ways, make) =>
    ways.map((way) => {
      const n = note();
      make(way, n);
      return n;
    });

  /**
   * A wave circled, maybe named beside the circle.
   * @param {string} name @param {number} cx @param {number} top the wave's peak
   * @param {number} x0 @param {number} x1 where it starts and ends @param {Hand} by
   */
  const circled = (name, cx, top, x0, x1, by) =>
    each(['alone', 'over', 'left', 'right'], (where, n) => {
      const rx = (x1 - x0) / 2 + rnd(0.6, 1);
      const ry = (BASE - top) / 2 + rnd(0.8, 1.3);
      const cy = (top + BASE) / 2 - rnd(0, 0.3);
      ring(n, cx + rnd(-0.15, 0.15), cy, rx, ry);
      if (where === 'over') write(n, name, cx, cy - ry - 0.5, by);
      if (where === 'left') write(n, name, cx - rx - 0.5, cy - ry * 0.3, by, 1);
      if (where === 'right')
        write(n, name, cx + rx + 0.5, cy - ry * 0.3, by, 0);
    });
  /**
   * A wave named: the letter over it, or higher with an arrow down to it.
   * @param {string} name @param {number} cx @param {number} top @param {Hand} by
   */
  const named = (name, cx, top, by) =>
    each(['over', 'arrow', 'aside'], (how, n) => {
      if (how === 'over') {
        write(n, name, cx + rnd(-0.3, 0.3), top - rnd(0.8, 1.4), by);
      } else if (how === 'arrow') {
        const y = top - rnd(3.4, 4.4);
        write(n, name, cx + rnd(-0.4, 0.4), y, by);
        arrow(n, cx + rnd(-0.2, 0.2), y + 0.6, cx, top - 0.5);
      } else {
        const x = cx - rnd(2.8, 3.6);
        const y = top - rnd(2.2, 3);
        write(n, name, x, y, by, 1);
        arrow(n, x + 0.4, y - by.h * 0.4, cx - 0.4, top - 0.4);
      }
    });
  /**
   * An interval bracketed below the waves or above them, with its value.
   * @param {string} name @param {number} x0 @param {number} x1
   * @param {number} below @param {number} above the bracket's line, either way
   * @param {Hand} by
   */
  const measured = (name, x0, x1, below, above, by) => {
    const says = jot(name, x1 - x0);
    return each(
      [0.5, 0, 1].flatMap((align) => [
        [1, align],
        [-1, align],
      ]),
      ([away, align], n) => {
        const y = away > 0 ? below : above;
        const reach = bracket(n, x0, x1, y, -away);
        const x = align === 0.5 ? (x0 + x1) / 2 : align ? x1 : x0;
        const baseline = away > 0 ? y + reach + 0.9 + by.h : y - reach - 0.9;
        write(n, says, x, baseline, by, align);
      },
    );
  };
  /** Whether the click was after the held beat's R peak. */
  let after = false;
  /**
   * The two R peaks an RR interval is read between: the held beat's and the
   * one on the side that was clicked.
   * @param {number} i
   */
  const pair = (i) =>
    (after && geo[i + 1]) || i === 0
      ? [geo[i], geo[i + 1]]
      : [geo[i - 1], geo[i]];

  /**
   * The marks, by kind: each makes a few placements and the one that fits
   * best is written.
   * @type {Record<string, (g: Geo, i: number, by: Hand) => Note[]>}
   */
  const KINDS = {
    circleP: (g, _, by) => circled('P', g.pPeak, P_Y, g.p, g.pEnd, by),
    nameP: (g, _, by) => named('P', g.pPeak, P_Y, by),
    // Marching out the P waves: a mark over this beat's and its neighbors'.
    marchP: (_, i) =>
      each(['asterisks', 'ticks'], (how, n) => {
        const size = rnd(0.45, 0.65);
        const y = P_Y - rnd(1, 1.5);
        for (const g of geo.slice(Math.max(0, i - 1), i + 2)) {
          const x = g.pPeak + rnd(-0.15, 0.15);
          if (how === 'asterisks') asterisk(n, x, y + rnd(-0.2, 0.2), size);
          else
            draw(
              n,
              [
                [
                  [x + rnd(-0.1, 0.1), y - 0.9],
                  [x, y + 0.2],
                ],
              ],
              0.05,
            );
        }
      }),
    pr: (g, _, by) =>
      measured('PR', g.p, g.on, BASE + rnd(1.3, 1.7), P_Y - rnd(0.8, 1.2), by),
    qrs: (g, _, by) =>
      measured('QRS', g.on, g.off, S_Y + rnd(1, 1.4), TOP - rnd(0.8, 1.2), by),
    circleR: (g, _, by) =>
      each(['tip', 'whole', 'tip R', 'whole R'], (what, n) => {
        const tip = what.startsWith('tip');
        const cx = tip ? g.x + rnd(-0.1, 0.2) : (g.on + g.off) / 2;
        const cy = tip ? TOP + rnd(1.2, 1.8) : (TOP + S_Y) / 2 + rnd(-0.3, 0.3);
        const rx = tip ? rnd(0.9, 1.3) : (g.off - g.on) / 2 + rnd(0.7, 1.1);
        const ry = tip ? rnd(1.6, 2.4) : (S_Y - TOP) / 2 + rnd(0.6, 1);
        ring(n, cx, cy, rx, ry);
        if (what.endsWith('R'))
          write(n, 'R', cx + rx + 0.5, cy - ry * 0.4, by, 0);
      }),
    checked: (g) =>
      each([0, -1.4, 1.4], (side, n) => {
        const size = rnd(0.8, 1.25);
        const x = g.x + side;
        const y = TOP - rnd(1, 1.6);
        /** @type {Pt} */
        const low = [x - 0.15 * size, y];
        draw(
          n,
          [
            [[x - 0.7 * size, y - 0.75 * size], low],
            [low, [x + 1.1 * size, y - 1.9 * size]],
          ],
          0.08,
        );
      }),
    nameR: (g, _, by) =>
      each(['right', 'left', 'over'], (where, n) => {
        const y = TOP + by.h + rnd(0.3, 1);
        if (where === 'right') write(n, 'R', g.off + rnd(0.4, 0.8), y, by, 0);
        if (where === 'left') write(n, 'R', g.on - rnd(0.4, 0.8), y, by, 1);
        if (where === 'over')
          write(n, 'R', g.x + rnd(-0.2, 0.3), TOP - 0.9, by);
      }),
    nameAll: (g, _, by) =>
      each(['beside', 'over'], (where, n) => {
        const small = 0.8;
        const h = by.h * small;
        write(n, 'P', g.pPeak, P_Y - 1.2, by, 0.5, small);
        write(n, 'Q', g.on - 0.7, Q_Y + 1.1 + h, by, 1, small);
        if (where === 'beside')
          write(n, 'R', g.off + 0.8, TOP + h + 0.4, by, 0, small);
        else write(n, 'R', g.x, TOP - 0.8, by, 0.5, small);
        write(n, 'S', g.off + 0.6, S_Y + 1 + h, by, 0, small);
        write(n, 'T', g.tPeak, T_Y - 1.2, by, 0.5, small);
      }),
    circleT: (g, _, by) =>
      circled('T', (g.tStart + g.t) / 2, T_Y, g.tStart, g.t, by),
    qt: (g, _, by) =>
      measured('QT', g.on, g.t, S_Y + rnd(1.1, 1.6), TOP - rnd(0.8, 1.2), by),
    nameT: (g, _, by) => named('T', g.tPeak, T_Y, by),
    // The ST segment, from the QRS's end to the T wave.
    st: (g, _, by) =>
      each(['below', 'arrow'], (how, n) => {
        const x = (g.off + g.tStart) / 2;
        if (how === 'below') {
          const y = BASE + rnd(1.2, 1.6);
          const reach = bracket(n, g.off, g.tStart, y, -1);
          write(n, 'ST', x, y + reach + 0.9 + by.h, by);
        } else {
          const y = T_Y - rnd(2.6, 3.4);
          write(n, 'ST', x + rnd(0.6, 1.2), y, by, 0);
          arrow(n, x + 0.6, y + 0.5, x, BASE - 0.5);
        }
      }),
    rr: (_, i, by) => {
      const [a, b] = pair(i);
      const v = sec(b.x - a.x);
      const says = pick([v, `${v}s`, v.slice(1), `RR ${v.slice(1)}`]);
      return each([-1, 1], (toward, n) => {
        const far = ticks(
          n,
          a.x,
          b.x,
          toward < 0 ? TOP - rnd(0.6, 1) : S_Y + rnd(1, 1.5),
          toward,
        );
        write(
          n,
          says,
          (a.x + b.x) / 2,
          toward < 0 ? far - 0.9 : far + 0.9 + by.h,
          by,
        );
      });
    },
    rate: (_, i, by) => {
      const [a, b] = pair(i);
      const bpm = Math.round((60 * MM_PER_SECOND) / (b.x - a.x));
      const says = pick([`${bpm}`, `HR ${bpm}`, `${bpm} bpm`]);
      return each([0, -0.5, 0.5, 2], (shift, n) => {
        const y = shift === 2 ? rnd(12.5, 14) : TOP - rnd(1.2, 1.8);
        const x = (a.x + b.x) / 2 + (shift === 2 ? 0 : shift) * (b.x - a.x);
        write(n, says, x + rnd(-0.6, 0.6), y, by);
        if (chance(0.3)) {
          const { x0, x1 } = n.text[0];
          draw(n, [
            [
              [x0 + 0.3, y + 0.8],
              [x1 - 0.2, y + 0.7 + rnd(-0.2, 0.2)],
            ],
          ]);
        }
      });
    },
    rule300: (_, i, by) => {
      // Rate by the big boxes between R peaks: 300 over their count.
      const [a, b] = pair(i);
      const boxes = ((b.x - a.x) / 5).toFixed(1).replace(/\.0$/, '');
      const says = `300/${boxes}≈${Math.round(300 / Number(boxes))}`;
      return each([0, -0.5, 0.5, 'ticks', 'between'], (where, n) => {
        let y = where === 'between' ? rnd(12.5, 14) : TOP - rnd(1.2, 1.8);
        if (where === 'ticks')
          y = ticks(n, a.x, b.x, TOP - rnd(0.6, 1), -1) - 0.5;
        const shift = typeof where === 'number' ? where * (b.x - a.x) : 0;
        write(n, says, (a.x + b.x) / 2 + shift, y, by);
      });
    },
  };
  /** What a click on each part of a beat can mark. */
  const FAMILIES = {
    p: ['circleP', 'nameP', 'pr', 'marchP'],
    qrs: ['qrs', 'nameR', 'nameAll', 'circleR', 'checked'],
    t: ['circleT', 'qt', 'nameT', 'st'],
    rhythm: ['rr', 'rate', 'rule300'],
  };
  /** @typedef {keyof typeof FAMILIES} Family */
  /**
   * The part of beat i under a point on the paper (mm).
   * @param {Geo} g @param {number} x @param {number} y @returns {Family}
   */
  const part = (g, x, y) => {
    if (y < TOP - 0.3) return 'rhythm';
    if (x < g.on - 0.3) return 'p';
    if (x < g.off + 0.6) return 'qrs';
    return 't';
  };

  // What a note shouldn't cover: the trace, the printed labels, the paper's
  // edge, and other notes.
  const TRACE = [
    ...geo.flatMap((g) => [
      box(g.p, P_Y - 0.3, g.pEnd, BASE + 0.3),
      box(g.on - 0.2, TOP - 0.3, g.off + 0.2, S_Y + 0.3),
      box(g.tStart, T_Y - 0.3, g.t, BASE + 0.3),
    ]),
    box(0, BASE - 0.4, END, BASE + 0.4),
    // The strip opens on the T wave of the beat before it.
    box(0, T_Y - 0.3, Math.min(8, geo[0]?.p ?? 8), BASE + 0.3),
  ];
  const PAPER = box(0.6, 0.6, W - 0.6, H - 0.6);
  const labels = () => {
    const paper = strip.getBoundingClientRect();
    if (!paper.width) return [];
    const k = W / paper.width;
    return [...strip.querySelectorAll('.strip-print, .strip-tick')].map(
      (el) => {
        const r = el.getBoundingClientRect();
        // With a little clearance, so notes don't crowd them.
        return box(
          (r.left - paper.left) * k - 0.5,
          (r.top - paper.top) * k - 0.5,
          (r.right - paper.left) * k + 0.5,
          (r.bottom - paper.top) * k + 0.5,
        );
      },
    );
  };
  /** @param {Box} a @param {Box} b */
  const overlap = (a, b) =>
    Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
    Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  /** @param {Box} a */
  const area = (a) => (a.x1 - a.x0) * (a.y1 - a.y0);
  /** @param {Box} a @param {Box[]} others */
  const covers = (a, others) =>
    others.reduce((sum, b) => sum + overlap(a, b), 0);
  /**
   * How badly a note fits: text over anything, figures over labels or other
   * notes, and anything off the paper.
   * @param {Note} n @param {Box[]} printed @param {Box[]} taken
   */
  const misfit = (n, printed, taken) =>
    n.text.reduce(
      (sum, b) =>
        sum +
        6 * covers(b, TRACE) +
        6 * covers(b, printed) +
        3 * covers(b, taken),
      0,
    ) +
    n.figure.reduce(
      (sum, b) => sum + 4 * covers(b, printed) + 2 * covers(b, taken),
      0,
    ) +
    [...n.text, ...n.figure].reduce(
      (sum, b) => sum + 8 * (area(b) - overlap(b, PAPER)),
      0,
    );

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
  /** @param {Element} el @returns {Box[]} */
  const boxesOf = (el) =>
    (el.getAttribute('data-boxes') ?? '')
      .split(',')
      .filter(Boolean)
      .map((s) => {
        const [x0, y0, x1, y1] = s.split(' ').map(Number);
        return box(x0, y0, x1, y1);
      });

  let last = '';
  /**
   * Marks beat i: a kind from the family that it doesn't carry yet (and
   * not the last kind written), in the placement that fits best.
   * @param {number} i @param {Family} family
   */
  const mark = (i, family) => {
    const kinds = FAMILIES[family];
    const done = new Set(
      written()
        .filter((el) => el.getAttribute('data-beat') === String(i))
        .map((el) => el.getAttribute('data-kind')),
    );
    const fresh = kinds.filter((k) => !done.has(k) && k !== last);
    const kind = pick(fresh.length ? fresh : kinds.filter((k) => k !== last));
    const printed = labels();
    const taken = written().flatMap(boxesOf);
    // The kind picked first; if it can't find a clean spot, the family's
    // others try, and the best fit wins.
    /** @type {{ misfit: number, n: Note, kind: string, by: Hand } | undefined} */
    let best;
    for (const k of [kind, ...kinds.filter((other) => other !== kind)]) {
      const by = hand();
      const options = KINDS[k](geo[i], i, by);
      // Shuffled, so placements that fit equally well take turns.
      for (let j = options.length - 1; j > 0; j--) {
        const r = Math.floor(Math.random() * (j + 1));
        [options[j], options[r]] = [options[r], options[j]];
      }
      for (const n of options) {
        const score = misfit(n, printed, taken);
        if (!best || score < best.misfit - 1e-6) {
          best = { misfit: score, n, kind: k, by };
        }
      }
      if (best && best.misfit < 0.4) break;
    }
    if (!best) return;
    put(best.n, i, best.kind, best.by);
    last = best.kind;
  };

  /**
   * Puts a note on the paper, wet, written stroke by stroke.
   * @param {Note} n @param {number} i @param {string} kind @param {Hand} by
   */
  const put = (n, i, kind, by) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'strip-note strip-note--wet');
    g.setAttribute('stroke-width', f(by.width));
    g.setAttribute('data-beat', String(i));
    g.setAttribute('data-kind', kind);
    g.setAttribute('data-says', n.says.join(' / '));
    g.setAttribute(
      'data-boxes',
      [...n.text, ...n.figure]
        .map((b) => [b.x0, b.y0, b.x1, b.y1].map((v) => v.toFixed(1)).join(' '))
        .join(','),
    );
    let at = 0;
    for (const s of n.strokes) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', s.d);
      path.setAttribute('pathLength', '1');
      g.append(path);
      if (reduced.matches) continue;
      const duration = Math.max(45, (s.length / by.speed) * 1000);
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
    const notes = layer();
    notes.append(g);
    while (notes.children.length > MOST) notes.firstElementChild?.remove();
  };

  // Holding another beat, or none, dries what the last hold wrote.
  strip.addEventListener('strip:held', () => {
    for (const el of written()) el.classList.remove('strip-note--wet');
  });
  // strip.js has already held the clicked beat. A keyboard click (detail 0)
  // has no point on the paper, so it marks any part of the beat.
  strip.addEventListener('click', (event) => {
    const i = beats.indexOf(/** @type {HTMLElement} */ (event.target));
    if (i < 0 || !beats[i].classList.contains('strip-beat--held')) return;
    const paper = strip.getBoundingClientRect();
    if (event.detail === 0 || !paper.width) {
      after = chance(0.5);
      mark(i, pick(/** @type {Family[]} */ (Object.keys(FAMILIES))));
      return;
    }
    const x = ((event.clientX - paper.left) / paper.width) * W;
    const y = ((event.clientY - paper.top) / paper.height) * H;
    after = x > geo[i].x;
    mark(i, part(geo[i], x, y));
  });
}
// Like strip.js, it waits for the reel (reel.js) to hand over the strip.
if (document.documentElement.classList.contains('reel-on')) {
  addEventListener('reel:done', startMarks, { once: true });
} else {
  startMarks();
}
