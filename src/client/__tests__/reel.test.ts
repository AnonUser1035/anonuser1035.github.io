import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import { buildStrip } from '../../lib/ecg.ts';
import { FakeCSSAnimation, loadHome } from './page.ts';

/** The homepage's reel (src/client/reel.js), with layout stubbed. */
const STEP = 360; // px between stops
const LAST = MILESTONES.length * STEP;
const geometry = buildStrip(MILESTONES.length);

let y = 0;
let frames: FrameRequestCallback[] = [];
let glides: number[] = [];

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector(selector) as T;
const beats = () => [...document.querySelectorAll<HTMLElement>('.strip-beat')];
const label = () => $('.caption-current .caption-label')?.textContent ?? '';
const paper = () =>
  $('.strip-reveal').getAnimations()[0] as unknown as { currentTime: number };

/** Runs animation frames until the pen catches up. */
function flush() {
  for (let i = 0, now = 0; frames.length && i < 500; i++) {
    const queued = frames;
    frames = [];
    now += 16;
    for (const frame of queued) frame(now);
  }
}
/** The reader scrolls to `to` and stops. */
function scroll(to: number) {
  y = to;
  window.dispatchEvent(new Event('scroll'));
  window.dispatchEvent(new Event('scrollend'));
  flush();
}
/** The page moves through `to` without coming to rest there. */
function passBy(to: number) {
  y = to;
  window.dispatchEvent(new Event('scroll'));
  flush();
}
/** Lets the pull decide, then lands wherever it glides. */
function rest() {
  vi.advanceTimersByTime(600);
  flush();
}

/** Stand-ins for layout, scrolling and the print animations. */
function stubs() {
  y = 0;
  frames = [];
  glides = [];
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => y,
  });
  window.scrollTo = ((options: ScrollToOptions) => {
    glides.push(options.top ?? 0);
    scroll(options.top ?? 0);
  }) as typeof window.scrollTo;
  window.requestAnimationFrame = (callback) => frames.push(callback);
  window.cancelAnimationFrame = () => {};
  Object.assign(globalThis, {
    ResizeObserver: class {
      observe() {}
    },
  });
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const k = /--k:(\d+)/.exec(this.getAttribute('style') ?? '')?.[1];
    const reel = document.documentElement.classList.contains('reel-on');
    let top = 0;
    if (this.classList.contains('reel-stop')) top = Number(k) * STEP;
    // The letter sits under the reel's stops until the reel folds away.
    if (this.classList.contains('letter')) top = (reel ? LAST : 0) + 600;
    return { top: top - y, left: 0, width: 0, height: 0 } as DOMRect;
  };
}
/** Named print animations on the paper, the beats and the pen. */
function prints() {
  const fakes = new Map<Element, FakeCSSAnimation[]>();
  const fake = (name: string) =>
    Object.assign(new FakeCSSAnimation(), {
      animationName: name,
      currentTime: 0,
      playState: 'running',
      effect: { getComputedTiming: () => ({ duration: 3400 }) },
      pause() {
        this.playState = 'paused';
      },
      finish() {
        this.playState = 'finished';
      },
    });
  fakes.set($('.strip-reveal'), [fake('strip-print')]);
  fakes.set($('.strip-pen'), [fake('strip-appear')]);
  for (const beat of beats()) fakes.set(beat, [fake('strip-arm')]);
  Element.prototype.getAnimations = function (
    this: Element,
    options?: GetAnimationsOptions,
  ) {
    const own = options?.subtree
      ? [...fakes].filter(([el]) => this.contains(el)).flatMap(([, a]) => a)
      : (fakes.get(this) ?? []);
    return own as unknown as Animation[];
  };
}

describe('the reel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    loadHome({
      reel: true,
      before: () => {
        stubs();
        prints();
      },
    });
    flush();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on the calibration pulse with the pen waiting and no caption', () => {
    expect(document.documentElement.classList).toContain('reel-on');
    // A reload starts over from the top rather than landing mid-way.
    expect(history.scrollRestoration).toBe('manual');
    expect(label()).toBe('');
    expect(
      beats().filter((b) => b.getAttribute('aria-selected') === 'true'),
    ).toHaveLength(0);
    // Printed up to just before the first beat.
    const time = paper().currentTime;
    expect(time).toBeGreaterThan(0);
    expect(time).toBeLessThan((3400 * geometry.beats[0].x) / 250);
    expect($('.reel-head').style.display).toBe('');
  });

  it('prints each beat as the page scrolls to it and brings up its caption', () => {
    scroll(4 * STEP);
    expect(label()).toBe(`${MILESTONES[3].label}.`);
    expect(beats()[3].getAttribute('aria-selected')).toBe('true');
    expect(beats()[3].tabIndex).toBe(0);
    expect(Number($('.strip-marker').getAttribute('cx'))).toBeCloseTo(
      geometry.beats[3].x,
      3,
    );
    // A third of the way on, the pen is short of the next R peak; by two
    // thirds it has passed it.
    scroll(4.3 * STEP);
    expect(label()).toBe(`${MILESTONES[3].label}.`);
    scroll(4.7 * STEP);
    expect(label()).toBe(`${MILESTONES[4].label}.`);
  });

  it('takes the trace back with the scroll until the last beat is reached', () => {
    scroll(6 * STEP);
    const six = paper().currentTime;
    scroll(2 * STEP);
    expect(paper().currentTime).toBeLessThan(six);
    expect(label()).toBe(`${MILESTONES[1].label}.`);
    expect($('.reel-head').style.display).toBe('');
  });

  it('pulls on to the next beat the way the scroll was going', () => {
    scroll(2 * STEP);
    rest();
    scroll(2 * STEP + 50);
    rest();
    expect(glides.at(-1)).toBe(3 * STEP);
    expect(label()).toBe(`${MILESTONES[2].label}.`);
    scroll(3 * STEP - 30);
    rest();
    expect(glides.at(-1)).toBe(2 * STEP);
    // A long fling lands past several and goes on to the next.
    scroll(7 * STEP + 100);
    rest();
    expect(glides.at(-1)).toBe(8 * STEP);
  });

  it('falls back from a nudge of a few pixels', () => {
    scroll(5 * STEP);
    rest();
    scroll(5 * STEP + 4);
    rest();
    expect(glides.at(-1)).toBe(5 * STEP);
  });

  it.each([
    ['a scroll straight back up', () => passBy(LAST - 200)],
    ['the next wheel', () => window.dispatchEvent(new Event('wheel'))],
    ['the next touch', () => window.dispatchEvent(new Event('touchstart'))],
  ])('folds on %s once the timeline is out, without waiting to rest', (_, move) => {
    passBy(LAST + 100);
    expect(document.documentElement.classList).toContain('reel-on');
    move();
    expect(document.documentElement.classList).not.toContain('reel-on');
  });

  it('never pulls back to the last beat once into the letter', () => {
    scroll(LAST + 200);
    rest();
    // Only the fold-away's same-frame shift, never a glide back to LAST.
    expect(glides).toEqual([200]);
  });

  it('waits for the finger to lift before pulling', () => {
    window.dispatchEvent(new Event('touchstart'));
    scroll(STEP + 120);
    rest();
    expect(glides).toEqual([]);
    window.dispatchEvent(new Event('touchend'));
    rest();
    expect(glides).toEqual([2 * STEP]);
  });

  it('waits out a fling after the finger lifts', () => {
    window.dispatchEvent(new Event('touchstart'));
    passBy(STEP + 120);
    window.dispatchEvent(new Event('touchend'));
    // The page is still moving: each scroll pushes the pull back.
    for (let i = 1; i <= 6; i++) {
      vi.advanceTimersByTime(100);
      passBy(STEP + 120 + i * 300);
    }
    expect(glides).toEqual([]);
    rest();
    expect(glides).toEqual([7 * STEP]);
  });

  it('answers only the scroll while it prints: no hover or clicks', () => {
    scroll(5 * STEP);
    const beat = beats()[1];
    beat.dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
    );
    beat.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(label()).toBe(`${MILESTONES[4].label}.`);
    expect(glides).toEqual([]);
    expect($('.strip-hold')).toBeNull();
  });

  it('steps with the year labels and the arrow keys', () => {
    scroll(3 * STEP);
    const strip = $('.strip');
    strip.dispatchEvent(new CustomEvent('strip:hold', { detail: 6 }));
    expect(glides.at(-1)).toBe(7 * STEP);
    strip.dispatchEvent(new CustomEvent('strip:hold', { detail: -1 }));
    expect(glides).toHaveLength(1);
    beats()[6].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    expect(glides.at(-1)).toBe(6 * STEP);
  });

  it('folds into the usual page the moment the whole timeline is out', () => {
    scroll(LAST);
    rest();
    const root = document.documentElement;
    expect(root.classList).not.toContain('reel-on');
    // The Back button returns to where the reader left the page from here.
    expect(history.scrollRestoration).toBe('auto');
    // The page moves up by the reel's height in the same frame, so nothing
    // on screen moves: the last beat's stop becomes the top of the page.
    expect(glides).toEqual([0]);
    expect($('.reel-head')).toBeNull();
    expect(paper().currentTime).toBe(3400);
    // strip.js has the strip, still showing the beat the reel ended on.
    expect(label()).toBe(`${MILESTONES.at(-1)?.label}.`);
    const strip = $('.strip');
    beats()[2].dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
    );
    expect(label()).toBe(`${MILESTONES[2].label}.`);
    strip.dispatchEvent(
      new PointerEvent('pointerleave', { pointerType: 'mouse' }),
    );
    expect(label()).toBe('');
    expect($('.caption-hint').hidden).toBe(false);
    beats()[2].dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 }),
    );
    expect(beats()[2].classList).toContain('strip-beat--held');
    // Scrolling either way is ordinary scrolling now.
    scroll(400);
    rest();
    scroll(0);
    rest();
    expect(glides).toEqual([0]);
  });
});

describe('the reel under reduced motion', () => {
  it('starts printed, and the scroll moves only the selection', () => {
    loadHome({ reel: true, reducedMotion: true, before: stubs });
    flush();
    expect($('.reel-head').style.display).toBe('none');
    scroll(3 * STEP);
    expect(label()).toBe(`${MILESTONES[2].label}.`);
  });
});

describe('coming back with the Back button', () => {
  it('skips the reel: the usual page, where the reader left it', () => {
    loadHome({ before: stubs });
    flush();
    expect(document.documentElement.classList).not.toContain('reel-on');
    expect(history.scrollRestoration).toBe('auto');
    expect($('.reel-head')).toBeNull();
    expect($('.caption-hint').hidden).toBe(false);
    // strip.js has the strip from the start, and scrolling is only scrolling.
    beats()[2].dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
    );
    expect(label()).toBe(`${MILESTONES[2].label}.`);
    scroll(2 * STEP + 50);
    vi.useFakeTimers();
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    expect(glides).toEqual([]);
  });
});
