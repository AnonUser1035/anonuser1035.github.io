import { afterEach, describe, expect, it, vi } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import { beats, MM_PER_SECOND, toX, waves } from '../../lib/ecg.ts';
import { loadHome } from './page.ts';

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;
const $$ = (selector: string) => [...document.querySelectorAll(selector)];
const beat = (i: number) => $$('.strip-beat')[i] as HTMLElement;
const notes = () => $$('.strip > .strip-svg .strip-note') as SVGGElement[];
const wet = () =>
  notes().filter((n) => n.classList.contains('strip-note--wet'));
const click = (target: Element, init: MouseEventInit = {}) =>
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, detail: 1, ...init }),
  );
const escape = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );

// The paper at 4 px per mm, so a click can land on a part of a beat.
const PX_PER_MM = 4;
const paper = () => {
  const strip = $('.strip');
  const width = Number(strip.dataset.width) * PX_PER_MM;
  const height = Number(strip.dataset.height) * PX_PER_MM;
  strip.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width,
      height,
      right: width,
      bottom: height,
    }) as DOMRect;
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

const timing = beats(MILESTONES.length);
const sec = (s: number) => Number(s.toFixed(2));
/** The numbers a note says, in order: ".16" is 0.16. */
const numbers = (says: string) =>
  [...says.matchAll(/\d*\.?\d+/g)].map((m) => Number(m[0]));

const FAMILIES = {
  p: ['circleP', 'nameP', 'pr', 'marchP'],
  qrs: ['qrs', 'nameR', 'nameAll', 'circleR', 'checked'],
  t: ['circleT', 'qt', 'nameT', 'st'],
  rhythm: ['rr', 'rate', 'rule300'],
};

describe('pen marks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leave the paper alone until a beat is clicked', () => {
    loadHome();
    expect($('.strip-notes')).toBeNull();
    beat(3).dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    expect($('.strip-notes')).toBeNull();
  });

  it('write a note on the held beat with every click, wet in crimson', () => {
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

  it('mark the part of the beat that was clicked', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(7));
    loadHome();
    paper();
    const wave = waves(timing[6]);
    const r = toX(timing[6].r);
    const parts: Array<[keyof typeof FAMILIES, number, number]> = [
      ['p', toX(wave.pPeak), 19],
      ['qrs', r, 14],
      ['t', toX(wave.tPeak), 18],
      ['rhythm', r - 4, 3],
    ];
    for (const [family, x, y] of parts) {
      at(6, x, y);
      expect(FAMILIES[family]).toContain(
        notes().at(-1)?.getAttribute('data-kind'),
      );
    }
  });

  it('write only true numbers, measured from the trace', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(20261130));
    // Two clicks on one part of every beat, a page for each part, so the
    // notes stay under the 40 the paper holds.
    const all: SVGGElement[] = [];
    for (const part of ['p', 'qrs', 't', 'rhythm']) {
      loadHome();
      paper();
      timing.forEach((beatTiming, i) => {
        const wave = waves(beatTiming);
        const r = toX(beatTiming.r);
        for (let k = 0; k < 2; k++) {
          if (part === 'p') at(i, toX(wave.pPeak), 19);
          if (part === 'qrs') at(i, r, 14);
          if (part === 't') at(i, toX(wave.tPeak), 18);
          // Above the peaks, before this beat's R: the interval into it.
          if (part === 'rhythm') at(i, r - 4, 3);
        }
      });
      all.push(...notes());
    }
    // Every kind that writes a number, at least once.
    expect(all.map((n) => n.getAttribute('data-kind'))).toEqual(
      expect.arrayContaining(['pr', 'qrs', 'qt', 'rr', 'rate', 'rule300']),
    );
    for (const note of all) {
      const i = Number(note.getAttribute('data-beat'));
      const says = note.getAttribute('data-says') ?? '';
      const said = numbers(says);
      const wave = waves(timing[i]);
      // Clicked before the R peak: the interval from the beat before it.
      const [a, b] =
        i === 0 ? [timing[0], timing[1]] : [timing[i - 1], timing[i]];
      const rr = b.r - a.r;
      switch (note.getAttribute('data-kind')) {
        case 'pr':
          expect(said).toEqual([sec(wave.qrsOnset - timing[i].pStart)]);
          expect(said).toEqual([0.16]);
          break;
        case 'qrs':
          expect(said).toEqual([0.08]);
          break;
        case 'qt':
          expect(said).toEqual([sec(timing[i].tEnd - wave.qrsOnset)]);
          break;
        case 'rr':
          expect(said).toEqual([sec(rr)]);
          break;
        case 'rate':
          expect(said).toEqual([Math.round(60 / rr)]);
          break;
        case 'rule300': {
          // 300 over the big boxes (0.2 s) between the R peaks.
          const [three, boxes, bpm] = said;
          expect(three).toBe(300);
          expect(boxes).toBe(Number((rr / 0.2).toFixed(1)));
          expect(bpm).toBe(Math.round(300 / boxes));
          expect(Math.abs(bpm - 60 / rr)).toBeLessThan(2);
          break;
        }
        default:
          // Circles and names say only the waves' names.
          expect(says).toMatch(/^(ST|[PQRST])?( \/ [PQRST])*$/);
      }
    }
    // The rhythm speeds up: 76 at the start, 107 by now.
    expect(Math.round(60 / (timing[1].r - timing[0].r))).toBe(76);
    expect(Math.round(60 / (timing[14].r - timing[13].r))).toBe(107);
    expect(MM_PER_SECOND).toBe(25);
  });

  it('read an interval on the side of the R peak that was clicked', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(3));
    loadHome();
    paper();
    const r = toX(timing[1].r);
    for (let k = 0; k < 3; k++) at(1, r + 4, 3);
    const after = timing[2].r - timing[1].r;
    for (const note of notes()) {
      const said = numbers(note.getAttribute('data-says') ?? '');
      const kind = note.getAttribute('data-kind');
      if (kind === 'rr') expect(said).toEqual([sec(after)]);
      if (kind === 'rate') expect(said).toEqual([Math.round(60 / after)]);
    }
  });

  it('never write the same mark twice', () => {
    loadHome();
    for (let k = 0; k < 6; k++) click(beat(7));
    const drawn = notes().map((n) => n.innerHTML);
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('write stroke by stroke, or whole when motion is reduced', () => {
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

  it('mark a beat held from the keyboard too', () => {
    loadHome();
    click(beat(8), { detail: 0 }); // Enter
    expect(notes()).toHaveLength(1);
    expect(wet()).toHaveLength(1);
  });

  it('give way to the newest once the paper is full', () => {
    loadHome();
    for (let k = 0; k < 45; k++) click(beat(k % MILESTONES.length));
    expect(notes()).toHaveLength(40);
    expect(notes().at(-1)?.getAttribute('data-beat')).toBe(
      String(44 % MILESTONES.length),
    );
  });

  it('go with the printout when it’s torn off', () => {
    const { animations } = loadHome();
    click(beat(4));
    click(beat(6));
    $('.strip-pen-hit').dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    const torn = $('.strip-torn');
    expect(torn.querySelectorAll('.strip-note')).toHaveLength(2);
    expect(notes()).toHaveLength(0);
    animations.find((a) => a.target === torn)?.finish();
    // Fresh paper: the next click starts a new layer.
    click(beat(4));
    expect(notes()).toHaveLength(1);
  });
});
