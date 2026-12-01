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
/** Lets the letter finish writing the beat it's on (drafts.js). */
function written() {
  vi.advanceTimersByTime(10_000);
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
    // The letter sits in the pinned view, under the caption, until the
    // reel folds away; past the last stop the view scrolls on with it.
    if (this.classList.contains('letter')) {
      top = (reel ? Math.min(y, LAST) : 0) + 600;
    }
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

  it('opens with the pen waiting and a cue to scroll in place of a caption', () => {
    expect(document.documentElement.classList).toContain('reel-on');
    // The cue, with the touch screen's wording beside it for CSS to pick.
    expect(document.documentElement.classList).toContain('reel-cue');
    expect($('.caption-cue .cue-scroll').textContent).toBe(
      'Scroll to continue.',
    );
    expect($('.caption-cue .cue-swipe').textContent).toBe('Swipe to continue.');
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
    // The cue goes once there's a beat to read.
    expect(document.documentElement.classList).not.toContain('reel-cue');
    // Screen readers hear the beat the reel has reached.
    const say = $('.reel-say');
    expect(say.getAttribute('aria-live')).toBe('polite');
    expect(say.textContent).toMatch(new RegExp(`^${MILESTONES[3].label}\\. `));
    expect(beats()[3].getAttribute('aria-selected')).toBe('true');
    expect(beats()[3].tabIndex).toBe(0);
    expect($('.strip-lift').getAttribute('visibility')).toBe('visible');
    expect(Number($('.strip-lift rect').getAttribute('x'))).toBeCloseTo(
      Number(beats()[3].dataset.p) - 0.4,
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

  /** The letter as it shows: struck words in [brackets]. */
  const shown = () => {
    const copy = $('.letter').cloneNode(true) as Element;
    for (const el of copy.querySelectorAll('.rev:not(.rev-on)')) el.remove();
    for (const el of copy.querySelectorAll('.rev-struck')) {
      el.textContent = `[${el.textContent}]`;
    }
    return (copy.textContent ?? '').replace(/\s+/g, ' ');
  };

  it('writes the letter as it read at each beat, and takes it back', () => {
    // On to April 2026: the EMT line and the list as they stood then.
    scroll(11 * STEP);
    rest();
    expect(document.documentElement.classList).toContain('reel-writing');
    written();
    expect(document.documentElement.classList).not.toContain('reel-writing');
    expect(shown()).toContain('I’m [training as] an EMT');
    expect(shown()).toContain('neuroscience junior at Johns Hopkins');
    expect(shown()).toContain('Advances in Focused Ultrasound');
    expect(shown()).toContain('All publications are on Google Scholar');
    expect(shown()).not.toContain('Fighting Sleep');
    expect($('.dateline').textContent).toBe(
      'Written in Baltimore, MD, April 2026',
    );
    expect(document.querySelector('.rev-fresh')).toBeNull();
    // Back to May 2025: the company has just joined the rugby line, dry.
    scroll(6 * STEP);
    rest();
    expect(shown()).toContain(
      'I play rugby for Hopkins. Three of my teammates and I started',
    );
    expect(shown()).not.toContain('Selected work');
    expect(shown()).not.toContain('EMT');
    expect(document.querySelector('.rev-fresh')).toBeNull();
    expect($('.dateline').textContent).toBe(
      'Written in Baltimore, MD, May 2025',
    );
  });

  it('folds into the usual letter’s own markup', () => {
    scroll(LAST);
    rest();
    written();
    expect(document.documentElement.classList).not.toContain('reel-on');
    expect(document.querySelector('.rev-w')).toBeNull();
    const dates = JSON.parse($('.dateline').dataset.dates ?? '[]');
    expect($('.dateline').textContent).toBe(dates.at(-1));
    expect($<HTMLElement>('.reel-sheet').style.transform).toBe('');
  });

  it('hurries the letter, then folds, when the reader moves on mid-sentence', () => {
    passBy(LAST + 100);
    expect(document.documentElement.classList).toContain('reel-writing');
    window.dispatchEvent(new Event('wheel'));
    expect(document.documentElement.classList).not.toContain('reel-on');
    expect(document.querySelector('.rev-pending, .rev-writing')).toBeNull();
  });

  const wheel = (deltaY: number) => {
    const event = new WheelEvent('wheel', { deltaY, cancelable: true });
    window.dispatchEvent(event);
    return event;
  };
  const key = (name: string, shiftKey = false) =>
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, shiftKey, cancelable: true }),
    );

  it('moves one beat per wheel gesture, however far it would have scrolled', () => {
    // One swipe's worth of wheel, momentum and all.
    for (let i = 0; i < 8; i++) expect(wheel(120).defaultPrevented).toBe(true);
    flush();
    expect(glides).toEqual([STEP]);
    // A pause ends the gesture; the next one, however small, is a beat.
    vi.advanceTimersByTime(300);
    wheel(30);
    flush();
    expect(glides).toEqual([STEP, 2 * STEP]);
    vi.advanceTimersByTime(300);
    wheel(-100);
    flush();
    expect(glides).toEqual([STEP, 2 * STEP, STEP]);
  });

  it('runs straight through to the letter on a gesture that means all of it', () => {
    for (let i = 0; i < 30; i++) wheel(100);
    flush();
    // Its momentum folds the reel on arrival (the page then moves up by the
    // reel's height, to 0), and the rest of it is spent there, so the
    // letter opens at its top.
    expect(glides).toEqual([STEP, LAST, 0]);
    expect(document.documentElement.classList).not.toContain('reel-on');
    expect(wheel(100).defaultPrevented).toBe(true);
    // A new gesture scrolls the letter as usual.
    vi.advanceTimersByTime(300);
    expect(wheel(100).defaultPrevented).toBe(false);
  });

  it('steps with the page keys, and End runs through', () => {
    key('ArrowDown');
    key(' ');
    expect(glides).toEqual([STEP, 2 * STEP]);
    key(' ', true);
    expect(glides.at(-1)).toBe(STEP);
    key('End');
    expect(glides.at(-1)).toBe(LAST);
  });

  it('moves one beat per swipe that isn’t a long fling', () => {
    const touch = (type: string, clientY?: number) => {
      const event = Object.assign(new Event(type, { cancelable: true }), {
        touches: clientY === undefined ? [] : [{ clientY }],
      });
      window.dispatchEvent(event);
      return event;
    };
    touch('touchstart', 600);
    for (let y = 590; y >= 480; y -= 10) {
      expect(touch('touchmove', y).defaultPrevented).toBe(true);
    }
    touch('touchend');
    flush();
    expect(glides).toEqual([STEP]);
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
    written();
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

  it('steps with the arrow keys', () => {
    scroll(7 * STEP);
    beats()[6].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    expect(glides.at(-1)).toBe(6 * STEP);
  });

  it('folds into the usual page once the letter has caught up', () => {
    scroll(LAST);
    rest();
    const root = document.documentElement;
    // The letter is still writing the last beat in.
    expect(root.classList).toContain('reel-writing');
    expect(root.classList).toContain('reel-on');
    written();
    expect(root.classList).not.toContain('reel-on');
    // The Back button returns to where the reader left the page from here.
    expect(history.scrollRestoration).toBe('auto');
    // The page moves up by the reel's height in the same frame, so nothing
    // on screen moves: the last beat's stop becomes the top of the page.
    expect(glides).toEqual([0]);
    expect($('.reel-head')).toBeNull();
    expect(paper().currentTime).toBe(3400);
    // strip.js has the strip, still showing the beat the reel ended on,
    // until the page settles: then the hint invites a click.
    expect(label()).toBe(`${MILESTONES.at(-1)?.label}.`);
    expect($('.reel-say')).toBeNull();
    vi.advanceTimersByTime(1700);
    expect(label()).toBe('');
    expect($('.caption-hint').hidden).toBe(false);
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

describe('the reel’s opening', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    loadHome({
      reel: true,
      intro: true,
      before: () => {
        stubs();
        prints();
        // A 1000px strip, all of it on screen.
        for (const selector of ['.strip', '.strip-scroller']) {
          Object.defineProperty($(selector), 'clientWidth', { value: 1000 });
        }
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('leaves the other scripts the paper’s size, whatever it films', () => {
    // The close-up changes the viewBox; the tear-off's target (fidgets.js)
    // still goes by the paper: from a millimeter before the pen dot.
    const strip = $('.strip');
    const { width, height } = strip.dataset;
    expect($('.strip-svg').getAttribute('viewBox')).not.toBe(
      `0 0 ${width} ${height}`,
    );
    const penX = Number($('.strip-pen').getAttribute('cx'));
    const share = ((penX - 1) / Number(width)) * 100;
    expect(share).toBeGreaterThan(50);
    expect(share).toBeLessThan(100);
    expect($('.strip-pen-hit').style.left).toBe(`${share}%`);
  });

  it('prints three beats close up, each writing part of the letter, then comes back to size', () => {
    const root = document.documentElement;
    const svg = $('.strip-svg');
    expect(root.classList).toContain('reel-intro');
    // Close up on the lead-in, before the strip starts, nothing written.
    const start = Number(
      $('.strip-intro').getAttribute('data-intro')?.split(' ')[0],
    );
    expect(start).toBeLessThan(-40);
    expect(Number(svg.getAttribute('viewBox')?.split(' ')[0])).toBeCloseTo(
      start - 1,
      3,
    );
    expect($('.lead').classList).not.toContain('rev-on');
    expect($('.closing').classList).not.toContain('rev-on');
    // No cue to scroll while the opening plays.
    expect(root.classList).not.toContain('reel-cue');
    flush();
    expect(root.classList).not.toContain('reel-intro');
    expect(root.classList).toContain('reel-cue');
    expect(svg.getAttribute('viewBox')).toBe('0 0 250 30');
    expect($('.strip').style.height).toBe('');
    vi.advanceTimersByTime(5000);
    for (const part of ['.lead', '.letter > p:last-child', '.closing']) {
      expect($(part).classList).toContain('rev-on');
    }
    expect($('.dateline').textContent).toBe('Written in Dallas, TX, June 2022');
    // The timeline hasn't started: no beat, no caption.
    expect(label()).toBe('');
  });

  it('skips to the end of the opening on any move', () => {
    window.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 100, cancelable: true }),
    );
    flush();
    expect(document.documentElement.classList).not.toContain('reel-intro');
    expect($('.closing').classList).toContain('rev-on');
    // That move only skipped; the next one is the first beat.
    expect(glides).toEqual([]);
  });
});
