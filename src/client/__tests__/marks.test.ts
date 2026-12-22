import { afterEach, describe, expect, it, vi } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import { loadHome } from './page.ts';

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;
const $$ = (selector: string) => [...document.querySelectorAll(selector)];
const beat = (i: number) => $$('.strip-beat')[i] as HTMLElement;
/** Every doodle on the sheet (the frenzy's scrawls are apart). */
const all = () =>
  ($$('.strip > .strip-svg .strip-note') as SVGGElement[]).filter(
    (n) => n.getAttribute('data-doodle') !== 'scrawl',
  );
const notes = all;
/** The frenzy's scrawls, oldest first. */
const scrawls = () =>
  $$('.strip > .strip-svg .strip-note[data-doodle="scrawl"]') as SVGGElement[];
const wet = () =>
  notes().filter((n) => n.classList.contains('strip-note--wet'));
const click = (target: Element, init: MouseEventInit = {}) =>
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, detail: 1, ...init }),
  );
const hover = (target: Element) =>
  target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
const leave = () => $('.strip').dispatchEvent(new PointerEvent('pointerleave'));
const escape = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );

const WIDTH = 250;
const HEIGHT = 30;
// The paper at 4 px per mm, so a click can land anywhere on a beat.
const PX_PER_MM = 4;
/** Boxes standing in for the printed labels, mm. */
const LABELS: Array<[number, number, number, number]> = [];
const rectOf = (x0: number, y0: number, x1: number, y1: number) =>
  ({
    left: x0 * PX_PER_MM,
    top: y0 * PX_PER_MM,
    right: x1 * PX_PER_MM,
    bottom: y1 * PX_PER_MM,
    width: (x1 - x0) * PX_PER_MM,
    height: (y1 - y0) * PX_PER_MM,
  }) as DOMRect;
const paper = () => {
  const strip = $('.strip');
  strip.getBoundingClientRect = () => rectOf(0, 0, WIDTH, HEIGHT);
  LABELS.length = 0;
  for (const el of $$('.strip-print, .strip-tick, .strip-pen-dot')) {
    const left = Number.parseFloat((el as HTMLElement).style.left || '0');
    const box: [number, number, number, number] = el.classList.contains(
      'strip-tick',
    )
      ? [(left * WIDTH) / 100 - 4, 24.5, (left * WIDTH) / 100 + 4, 29]
      : el.classList.contains('strip-print--speed')
        ? [190, 1.2, 249, 4]
        : el.classList.contains('strip-print--lead')
          ? [0.6, 1.2, 4, 4]
          : [left ? (left * WIDTH) / 100 - 1 : 240, 18, 249, 22];
    LABELS.push(box);
    (el as HTMLElement).getBoundingClientRect = () => rectOf(...box);
  }
};
/** Clicks beat i at a point on the paper, in mm. */
const at = (i: number, x: number, y: number) =>
  click(beat(i), { clientX: x * PX_PER_MM, clientY: y * PX_PER_MM });

// The same marks every run.
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const seed = (n: number) =>
  vi.spyOn(Math, 'random').mockImplementation(seeded(n));
/** A fresh page with the paper in place. */
const fresh = (n: number, options: Parameters<typeof loadHome>[0] = {}) => {
  seed(n);
  const page = loadHome(options);
  paper();
  return page;
};
/** The beat's x range, mm, as the click handler sees it. */
const beatX = (i: number) => {
  const { x } = beat(i).dataset;
  return Number(x);
};

type Pt = [number, number];
/** The points along a note's pen strokes, mm. */
const inkOf = (note: Element): Pt[] => {
  const out: Pt[] = [];
  for (const path of note.querySelectorAll('path')) {
    const v = (path.getAttribute('d') ?? '').match(/-?\d*\.?\d+/g)?.map(Number);
    if (!v || v.length < 2) continue;
    let [x, y] = v;
    out.push([x, y]);
    for (let k = 2; k + 5 < v.length; k += 6) {
      const [c1x, c1y, c2x, c2y, ex, ey] = v.slice(k, k + 6);
      for (let t = 0.25; t <= 1; t += 0.25) {
        const u = 1 - t;
        out.push([
          u ** 3 * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * ex,
          u ** 3 * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * ey,
        ]);
      }
      [x, y] = [ex, ey];
    }
  }
  return out;
};
/** The printed trace, as points about 0.1 mm apart. */
const traceOf = (): Pt[] => {
  const d = $('.strip-trace').getAttribute('d') ?? '';
  const v = d.slice(1).split('l');
  const [x0, y0] = v[0].match(/-?\d*\.?\d+/g)?.map(Number) ?? [0, 0];
  const nums = v[1].match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
  const out: Pt[] = [[x0, y0]];
  let [x, y] = [x0, y0];
  for (let k = 0; k + 1 < nums.length; k += 2) {
    const [dx, dy] = [nums[k], nums[k + 1]];
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.1));
    for (let s = 1; s <= steps; s++) {
      out.push([x + (dx * s) / steps, y + (dy * s) / steps]);
    }
    x += dx;
    y += dy;
  }
  return out;
};
/** Doodles that belong to the trace: [beat, doodle], by the library's order. */
const ATTACHED = new Set([
  '1:0',
  '2:0',
  '3:0',
  '6:0',
  '8:0',
  '11:1',
  '13:0',
  '14:0',
]);
const attached = (n: Element) =>
  ATTACHED.has(
    `${n.getAttribute('data-beat')}:${n.getAttribute('data-doodle')}`,
  );
const ids = (list: Element[]) =>
  list.map((n) => n.getAttribute('data-doodle') ?? '');

/** Spams clicks over every beat, at any height. */
const spam = (count: number) => {
  for (let k = 0; k < count; k++) {
    const i = Math.floor(Math.random() * MILESTONES.length);
    at(i, beatX(i) + (Math.random() - 0.5) * 8, 1 + Math.random() * 28);
  }
};

describe('pen doodles', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('leave the paper alone as the pointer passes over it', () => {
    vi.useFakeTimers();
    loadHome();
    for (const i of MILESTONES.keys()) {
      hover(beat(i));
      vi.advanceTimersByTime(400);
    }
    leave();
    vi.advanceTimersByTime(2000);
    expect($('.strip-notes')).toBeNull();
  });

  it('doodle once on a beat that’s rested on, and leave the rest to clicks', () => {
    vi.useFakeTimers();
    loadHome();
    hover(beat(3));
    vi.advanceTimersByTime(600);
    expect(notes()).toHaveLength(1);
    expect(wet()).toEqual(notes());
    expect(beat(3).classList).not.toContain('strip-beat--held');
    // Staying on, or coming back, draws no more; a click does.
    vi.advanceTimersByTime(5000);
    leave();
    expect(wet()).toHaveLength(0);
    hover(beat(3));
    vi.advanceTimersByTime(600);
    expect(notes()).toHaveLength(1);
    click(beat(3));
    expect(notes()).toHaveLength(2);
    // A beat that's clicked first has its doodle already.
    click(beat(5));
    vi.advanceTimersByTime(600);
    expect(notes()).toHaveLength(3);
  });

  it('stay wet on a held beat while another is hovered', () => {
    vi.useFakeTimers();
    loadHome();
    click(beat(3));
    hover(beat(5));
    vi.advanceTimersByTime(120 + 600);
    expect(wet().map((n) => n.getAttribute('data-beat'))).toEqual(['3', '5']);
    leave();
    expect(wet().map((n) => n.getAttribute('data-beat'))).toEqual(['3']);
  });

  it('doodle on the held beat with every click, wet in crimson', () => {
    loadHome();
    click(beat(3));
    click(beat(3));
    expect(beat(3).classList).toContain('strip-beat--held');
    expect(notes()).toHaveLength(2);
    expect(wet()).toHaveLength(2);
    for (const note of notes()) {
      expect(note.getAttribute('data-beat')).toBe('3');
      expect(note.querySelectorAll('path').length).toBeGreaterThan(0);
    }
    // Under the pen and the dot, over the trace.
    const layer = $('.strip-notes');
    expect(layer.nextElementSibling?.classList).toContain('strip-pen');
  });

  it('dry once another beat is held, or none; fresh ink stays wet', () => {
    loadHome();
    click(beat(3));
    click(beat(5));
    expect(wet().map((n) => n.getAttribute('data-beat'))).toEqual(['5']);
    escape();
    expect(wet()).toHaveLength(0);
    // Back on beat 3, only what's written now is wet.
    click(beat(3));
    expect(notes()).toHaveLength(3);
    expect(wet()).toEqual([notes()[2]]);
  });

  it('draw stroke by stroke, or whole when motion is reduced', () => {
    const { animations } = loadHome();
    click(beat(2));
    const paths = [...notes()[0].querySelectorAll('path')];
    expect(animations.map((a) => a.target)).toEqual(paths);
    for (const path of paths) expect(path.getAttribute('pathLength')).toBe('1');

    const still = loadHome({ reducedMotion: true });
    click(beat(2));
    expect(notes()).toHaveLength(1);
    expect(still.animations).toHaveLength(0);
  });

  it('stay hidden from screen readers', () => {
    loadHome();
    click(beat(2));
    const svg = $('.strip-svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.contains(notes()[0])).toBe(true);
    expect($$('.strip-note [tabindex], .strip-note text')).toHaveLength(0);
  });

  it('doodle on a beat held from the keyboard too', () => {
    loadHome();
    click(beat(8), { detail: 0 }); // Enter
    expect(notes()).toHaveLength(1);
    expect(wet()).toHaveLength(1);
  });

  it('land where you click: a low click draws low, a high click high', () => {
    // Beat 0's doodles are free ones, so nothing pulls them to the trace.
    const centers = (y: number) => {
      const out: number[] = [];
      for (let n = 1; n <= 6; n++) {
        fresh(n);
        at(0, beatX(0) + 3, y);
        const ys = inkOf(notes()[0]).map((p) => p[1]);
        out.push((Math.min(...ys) + Math.max(...ys)) / 2);
      }
      return out;
    };
    for (const y of centers(4)) expect(y).toBeLessThan(12);
    for (const y of centers(26)) expect(y).toBeGreaterThan(18);
  });

  it('keep an attached doodle on its hook, varied', () => {
    // Beat 1's jay stands on the R peak (doodle 0).
    const sides = new Set<number>();
    let seen = 0;
    for (let n = 1; n <= 24; n++) {
      fresh(n);
      for (let k = 0; k < 2; k++) at(1, beatX(1), 20);
      const jay = notes().find((m) => m.getAttribute('data-doodle') === '0');
      if (!jay) continue;
      seen++;
      const pts = inkOf(jay);
      const near = Math.min(
        ...pts.map(([x, y]) => Math.hypot(x - beatX(1), y - 7)),
      );
      expect(near).toBeLessThan(3.5);
      sides.add(
        Math.sign(pts.reduce((s, p) => s + p[0], 0) / pts.length - beatX(1)),
      );
    }
    expect(seen).toBeGreaterThan(10);
    // Facing either way.
    expect(sides.size).toBe(2);
  });

  it('give every beat three doodles, drawn in a random order, none twice', () => {
    const firsts = new Set<string>();
    for (let n = 1; n <= 30; n++) {
      fresh(n);
      for (let k = 0; k < 6; k++) at(4, beatX(4) + k, 10 + k * 2);
      // A doubt ("?") is no doodle: it takes none of the beat's turns.
      const made = ids(
        all().filter((m) => m.getAttribute('data-doodle') !== '?'),
      );
      expect(new Set(made.slice(0, 3))).toEqual(new Set(['0', '1', '2']));
      // Then the idle pool: no beat doodle twice.
      expect(made.slice(3).some((id) => /^\d+$/.test(id))).toBe(false);
      firsts.add(made[0]);
    }
    expect(firsts).toEqual(new Set(['0', '1', '2']));
    // Every beat has its three.
    MILESTONES.forEach((_, i) => {
      fresh(100 + i);
      for (let k = 0; k < 4; k++) at(i, beatX(i) + k * 2, 26);
      const own = all()
        .filter((m) => m.getAttribute('data-beat') === String(i))
        .map((m) => m.getAttribute('data-doodle'))
        .filter((id) => /^\d+$/.test(id ?? ''));
      // (Beat 12's R2 arrow needs the clear paper under the corner label.)
      expect(new Set(own).size).toBeGreaterThanOrEqual(i === 11 ? 2 : 3);
    });
  });

  it('draw the idle pool from a shuffle bag: nothing twice until it is used up', () => {
    const orders = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      fresh(n);
      // Past the beat's own three, every click is the pool.
      for (let k = 0; k < 40; k++) at(0, beatX(0) + (k % 5), 3 + (k % 9) * 2.6);
      const pool = ids(all()).filter((id) => !/^\d+$/.test(id) && id !== '?');
      expect(pool.length).toBeGreaterThan(12);
      // Ten doodles and loops, then the retraced wave if it has room: a pass has no repeats.
      const first = pool.slice(0, 11);
      expect(new Set(first).size).toBe(first.length);
      expect(pool).toContain('p0');
      orders.add(first.join());
    }
    expect(orders.size).toBeGreaterThan(6);
  });

  it('start every beat over when the printout is torn off', () => {
    fresh(3);
    const { animations } = loadHome();
    paper();
    for (let k = 0; k < 4; k++) at(4, beatX(4), 12);
    click(beat(6));
    $('.strip-pen-hit').dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    const torn = $('.strip-torn');
    expect(torn.querySelectorAll('.strip-note')).toHaveLength(5);
    expect(notes()).toHaveLength(0);
    animations.find((a) => a.target === torn)?.finish();
    // Fresh paper: the beat's doodles are all there to come again.
    for (let k = 0; k < 3; k++) at(4, beatX(4), 12);
    const made = ids(all()).filter((id) => id !== '?');
    expect(new Set(made)).toEqual(new Set(['0', '1', '2']));
  });

  it('doubt at most once a sheet, never first on a beat, and never use up a doodle', () => {
    // The first click on every beat is a doodle.
    for (let n = 1; n <= 12; n++) {
      fresh(n);
      MILESTONES.forEach((_, i) => {
        at(i, beatX(i), 14);
      });
      expect(ids(all())).not.toContain('?');
    }
    // Over many clicks: never more than one, and it does turn up.
    let seen = 0;
    for (let n = 1; n <= 24; n++) {
      fresh(n);
      for (let round = 0; round < 6; round++) {
        MILESTONES.forEach((_, i) => {
          at(i, beatX(i), 3 + ((round * 7 + i * 3) % 24));
        });
      }
      const doubts = ids(all()).filter((id) => id === '?').length;
      expect(doubts).toBeLessThanOrEqual(1);
      seen += doubts;
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('never overlap, spammed: no two marks touch, free ones keep off the trace and labels', () => {
    fresh(20261209);
    spam(300);
    const marks = notes();
    expect(marks.length).toBeGreaterThan(60);
    // A grid of every mark's ink points, 0.4 mm cells.
    const cells = new Map<string, Array<[Pt, number]>>();
    const points = marks.map(inkOf);
    points.forEach((pts, m) => {
      for (const p of pts) {
        const key = `${Math.floor(p[0] / 0.4)},${Math.floor(p[1] / 0.4)}`;
        cells.set(key, [...(cells.get(key) ?? []), [p, m]]);
      }
    });
    let closest = Number.POSITIVE_INFINITY;
    points.forEach((pts, m) => {
      for (const [x, y] of pts) {
        const cx = Math.floor(x / 0.4);
        const cy = Math.floor(y / 0.4);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (const [q, other] of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
              if (other !== m) {
                closest = Math.min(closest, Math.hypot(q[0] - x, q[1] - y));
              }
            }
          }
        }
      }
    });
    // Padding keeps them about half a millimeter apart.
    expect(closest).toBeGreaterThan(0.2);

    // Everything is on the paper, and off the printed labels.
    let strays = 0;
    for (const pts of points) {
      for (const [x, y] of pts) {
        if (x <= 0 || x >= WIDTH || y <= 0 || y >= HEIGHT) strays++;
        for (const [x0, y0, x1, y1] of LABELS) {
          if (x > x0 && x < x1 && y > y0 && y < y1) strays++;
        }
      }
    }
    expect(strays).toBe(0);
    // Free doodles stay off the trace (attached ones touch it where they
    // are meant to; a retraced wave lies on it).
    const tcells = new Map<string, Pt[]>();
    for (const p of traceOf()) {
      const key = `${Math.floor(p[0] / 0.4)},${Math.floor(p[1] / 0.4)}`;
      tcells.set(key, [...(tcells.get(key) ?? []), p]);
    }
    let touching = 0;
    marks.forEach((m, k) => {
      if (attached(m) || m.getAttribute('data-doodle') === 'retrace') return;
      for (const [x, y] of points[k]) {
        const cx = Math.floor(x / 0.4);
        const cy = Math.floor(y / 0.4);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (const q of tcells.get(`${cx + dx},${cy + dy}`) ?? []) {
              if (Math.hypot(q[0] - x, q[1] - y) < 0.15) touching++;
            }
          }
        }
      }
    });
    expect(touching).toBe(0);
  }, 30000);

  /** Hammers one beat until the paper gives up and the frenzy begins. */
  const frenzy = () => {
    for (let k = 0; k < 1500 && !scrawls().length; k++) {
      at(7, beatX(7) + 2, 3 + (k % 24));
      if (k % 7 === 0) spam(3);
    }
    expect(scrawls().length).toBeGreaterThan(0);
  };
  const reach = (el: Element) => {
    const pts = inkOf(el);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    return Math.hypot(
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
  };

  it('shrink as the paper fills, then lose it: nothing fades, scrawls begin', () => {
    fresh(7);
    spam(60);
    const early = notes().length;
    frenzy();
    expect(early).toBe(60);
    const kept = notes();
    expect(kept.length).toBeGreaterThan(early);
    for (let k = 0; k < 40; k++) at(7, beatX(7) + 2, 3 + (k % 24));
    // Every doodle is still there, and nothing is fading.
    for (const m of kept) expect(all()).toContain(m);
    expect(notes()).toHaveLength(kept.length);
    expect($$('.strip-note--out')).toHaveLength(0);
    expect(scrawls().length).toBeGreaterThan(30);
  });

  it('scrawl wilder with every click, and stay on the paper', () => {
    fresh(3);
    spam(60);
    frenzy();
    for (let k = 0; k < 40; k++) at(7, beatX(7) + 2, 3 + (k % 24));
    const sizes = scrawls().map(reach);
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    // Tight at first, a few mm across; then sprawling over several beats.
    expect(mean(sizes.slice(0, 4))).toBeLessThan(12);
    expect(mean(sizes.slice(-10))).toBeGreaterThan(mean(sizes.slice(0, 4)) * 4);
    expect(Math.max(...sizes)).toBeGreaterThan(60);
    // Never off the paper.
    for (const g of scrawls()) {
      for (const [x, y] of inkOf(g)) {
        // (The pen's curve may overshoot a turn by a fraction of a mm.)
        expect(x).toBeGreaterThanOrEqual(-0.5);
        expect(x).toBeLessThanOrEqual(WIDTH + 0.5);
        expect(y).toBeGreaterThanOrEqual(-0.5);
        expect(y).toBeLessThanOrEqual(HEIGHT + 0.5);
      }
    }
  });

  it('keep the page light in a frenzy: scrawls are recycled, doodles never', () => {
    fresh(5);
    spam(60);
    frenzy();
    const kept = notes();
    for (let k = 0; k < 300; k++) at(k % 15, beatX(k % 15) + 2, 3 + (k % 24));
    expect(scrawls().length).toBeLessThanOrEqual(120);
    expect(scrawls().length).toBeGreaterThan(100);
    expect(notes()).toHaveLength(kept.length);
  });

  it('start over when the printout is torn off in a frenzy', () => {
    const { animations } = fresh(9);
    spam(60);
    frenzy();
    click(beat(6));
    $('.strip-pen-hit').dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    const torn = $('.strip-torn');
    animations.find((a) => a.target === torn)?.finish();
    // Fresh paper: doodles again, a frenzy only when it fills again.
    for (let k = 0; k < 6; k++) at(4, beatX(4) + k, 4 + k * 3);
    expect(scrawls()).toHaveLength(0);
    expect(notes()).toHaveLength(6);
  });

  it('scrawl whole under reduced motion', () => {
    const page = fresh(4, { reducedMotion: true });
    spam(60);
    frenzy();
    expect(scrawls().length).toBeGreaterThan(0);
    expect(page.animations).toHaveLength(0);
  });

  it('write the same doodles for the same luck', () => {
    const run = () => {
      fresh(5);
      spam(20);
      return notes().map((m) => m.innerHTML);
    };
    expect(run()).toEqual(run());
  });

  it('use no more than a few milliseconds a click', () => {
    fresh(11);
    spam(40);
    const t = performance.now();
    spam(40);
    expect((performance.now() - t) / 40).toBeLessThan(25);
  });
});
