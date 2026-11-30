// @ts-check
/*
 * The homepage opens as a reel: the rhythm strip, before strip.js has it.
 * Scrolling the page prints the strip. The name, strip and caption stay
 * pinned while the pen draws the trace, and each beat's caption comes up as the pen
 * passes its R peak. Every beat is a stop: when a scroll comes to rest
 * between two, the page glides on to the next one the way it was going, so
 * one wheel notch or a short swipe moves exactly one beat, and a long fling
 * still carries through many. Past the last beat the letter scrolls freely,
 * and End or the scroll bar goes straight there. Until the reader has
 * reached the last beat once, the pen follows the scroll both ways, so
 * scrolling back takes the trace back with it; after that the strip stays
 * printed and scrolling back moves only the selection.
 *
 * The print is the strip's own CSS animations, paused and moved to the pen.
 * Under reduced motion there are none, so the strip is already printed and
 * scrolling only moves the selection. A sudden jump (End, a link to a
 * moment) prints quickly up to where the page lands.
 *
 * While it prints, the scroll is the only control: beats don't answer
 * hover or clicks (arrow keys, Home and End still step between them). The
 * reel is an introduction: the moment the whole timeline is out (the last
 * beat reached, or a fling or End past it), it folds away into the usual
 * page, with the letter right under the strip whichever way the reader
 * scrolls from then on, and strip.js takes over (hover, click to hold).
 * Reloading starts the reel again from the top; coming back with the Back
 * button doesn't (reel-on.js, in the head, turns the reel on or leaves the
 * usual page).
 *
 * The letter sits under the caption all the while, written the way it read
 * at the beat the pen is on (drafts.js): each beat the reel reaches is sent
 * to it as reel:beat. While it writes a beat's changes the reel doesn't
 * fold; a move that would fold it hurries the writing along instead.
 */
(() => {
  const root = document.documentElement;
  const strip = document.querySelector('.strip');
  const box = document.querySelector('.caption-box');
  const current = document.querySelector('.caption-current');
  const view = document.querySelector('.reel-view');
  const scroller = strip?.parentElement;
  const svg = strip?.querySelector('.strip-svg');
  const ink = strip?.querySelector('.strip-ink');
  const marks = strip?.querySelector('.strip-marks');
  const trace = strip?.querySelector('.strip-trace');
  const pen = strip?.querySelector('.strip-pen');
  const reveal = strip?.querySelector('.strip-reveal');
  // Left off (the reader came back): the usual page, and strip.js has it.
  if (!root.classList.contains('reel-on')) return;
  if (
    !(strip instanceof HTMLElement) ||
    !(box instanceof HTMLElement) ||
    !(view instanceof HTMLElement) ||
    !(scroller instanceof HTMLElement) ||
    !current ||
    !svg ||
    !ink ||
    !marks ||
    !trace ||
    !pen ||
    !reveal
  ) {
    root.classList.remove('reel-on');
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const PAPER_SPEED = 25; // mm/s: the slowest the pen catches up
  const CATCH_UP = 0.12; // s: how closely the pen follows the scroll
  const NUDGE = 8; // px: less than this from a stop falls back to it
  const QUIET = 180; // ms without wheel or key input before the pull
  const PRINTS = ['strip-print', 'strip-arm', 'strip-appear'];
  const beats = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-beat'),
  ]);
  const stops = /** @type {HTMLElement[]} */ ([
    ...document.querySelectorAll('.reel-stop'),
  ]);
  const ticks = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-tick'),
  ]);
  // One sizer per beat, after the hint's.
  const sizers = [...document.querySelectorAll('.caption-sizer')].slice(1);
  const width = Number((svg.getAttribute('viewBox') ?? '').split(' ')[2]);
  const penX = Number(pen.getAttribute('cx'));
  const printable = Number(reveal.getAttribute('width'));
  /** @param {HTMLElement} el @param {string} key */
  const mm = (el, key) => Number(el.dataset[key]);
  const peaks = beats.map((beat) => mm(beat, 'x'));
  const tickX = ticks.map(
    (tick) => (parseFloat(tick.style.left) / 100) * width,
  );

  // Where the pen rests at each stop: on the flat line before the first
  // beat, then between each beat and the next, then where it always ends.
  const restAt = [
    mm(beats[0], 'p') - 1.5,
    ...beats.map((beat, i) =>
      i < beats.length - 1 ? (mm(beat, 't') + mm(beats[i + 1], 'p')) / 2 : penX,
    ),
  ];

  // The trace as points, to put the pen on it: M x y, then relative lines.
  const numbers = (trace.getAttribute('d') ?? '')
    .match(/-?(?:\d+\.?\d*|\.\d+)/g)
    ?.map(Number) ?? [0, 0];
  const xs = [numbers[0]];
  const ys = [numbers[1]];
  for (let i = 2; i + 1 < numbers.length; i += 2) {
    xs.push(xs[xs.length - 1] + numbers[i]);
    ys.push(ys[ys.length - 1] + numbers[i + 1]);
  }
  /** @param {number} x mm */
  const traceY = (x) => {
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid;
    }
    const span = xs[hi] - xs[lo] || 1;
    return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / span;
  };

  // The pen while it prints: the size of the resting pen dot, at the
  // trace's leading edge, riding the gain with the ink.
  const head = document.createElementNS(NS, 'path');
  head.setAttribute('class', 'reel-head');
  ink.append(head);
  const marker = document.createElementNS(NS, 'circle');
  marker.setAttribute('class', 'strip-marker');
  marker.setAttribute('r', '1');

  /** @type {(animation: Animation) => animation is CSSAnimation} */
  const isPrint = (animation) =>
    animation instanceof CSSAnimation &&
    PRINTS.includes(animation.animationName);
  /** The print animations, including the eggs' pen target once it exists. */
  const prints = () => strip.getAnimations({ subtree: true }).filter(isPrint);
  /** The paper's own print, which a tear-off replays on its own clock. */
  const paper = () =>
    prints().find((animation) => animation.animationName === 'strip-print');
  const length = Number(paper()?.effect?.getComputedTiming().duration ?? 0);

  /** Document offsets of the stops, measured on layout. @type {number[]} */
  let tops = [];
  // Without print animations (reduced motion) the strip is already printed.
  let printed = length > 0 ? 0 : penX;
  let target = printed;
  let complete = false; // the reader has reached the last beat
  let selected = -1;
  let shown = -1;
  let focusNext = -1;
  let frame = 0;
  let last = 0;
  let done = false; // folded away: strip.js has the strip
  let folding = false; // the timeline is out; fold once the pen is done

  /** The pen's place for a scroll position, between the stops. */
  const headAt = (/** @type {number} */ y) => {
    if (!tops.length || y <= tops[0]) return restAt[0];
    for (let k = 1; k < tops.length; k++) {
      if (y < tops[k]) {
        const t = (y - tops[k - 1]) / (tops[k] - tops[k - 1]);
        return restAt[k - 1] + (restAt[k] - restAt[k - 1]) * t;
      }
    }
    return penX;
  };
  /** The last beat whose R peak is at or before x, or -1. */
  const beatAt = (/** @type {number} */ x) => {
    let index = -1;
    for (let i = 0; i < peaks.length && peaks[i] <= x; i++) index = i;
    return index;
  };
  /** @param {EventTarget | null} target */
  const indexOf = (target) =>
    beats.indexOf(/** @type {HTMLElement} */ (target));

  /** @param {number} index Beat to show in the caption, or -1 for none. */
  const show = (index) => {
    if (index === shown) return;
    beats[shown]?.setAttribute('aria-selected', 'false');
    shown = index;
    const beat = beats[index];
    if (!beat) {
      marker.remove();
      current.textContent = '';
      return;
    }
    beat.setAttribute('aria-selected', 'true');
    marker.setAttribute('cx', beat.dataset.x ?? '0');
    marker.setAttribute('cy', strip.dataset.markerY ?? '0');
    marks.append(marker);
    current.innerHTML = sizers[index].innerHTML;
  };
  /** The beat the scroll is on: it holds the caption and the tab stop. */
  const select = (/** @type {number} */ index) => {
    beats[selected]?.classList.remove('strip-beat--held');
    selected = index;
    const beat = beats[index];
    if (beat) {
      beat.classList.add('strip-beat--held');
      for (const other of beats) other.tabIndex = -1;
      beat.tabIndex = 0;
    }
    show(index);
    if (!done) dispatchEvent(new CustomEvent('reel:beat', { detail: index }));
  };
  /** The letter is still writing a beat's changes (drafts.js). */
  const writing = () => root.classList.contains('reel-writing');

  /** Moves the paper and the pen to `printed`. */
  const print = () => {
    const done = printed >= penX;
    const time = done ? length : (length * printed) / printable;
    for (const animation of prints()) {
      // Reduced motion: nothing prints, so every beat is ready at once.
      if (length === 0) animation.finish();
      else {
        animation.pause();
        animation.currentTime = time;
      }
    }
    head.style.display = done || length === 0 ? 'none' : '';
    // The resting pen's pulse runs on its own clock; keep it off the
    // paper until the pen gets there.
    if (pen instanceof SVGElement) {
      pen.style.visibility = done || length === 0 ? '' : 'hidden';
    }
    head.setAttribute(
      'd',
      `M${printed.toFixed(2)} ${traceY(printed).toFixed(2)}h0`,
    );
    ticks.forEach((tick, i) => {
      tick.style.visibility = printed >= tickX[i] ? '' : 'hidden';
    });
  };
  /** Phones: the paper runs under the pen, which holds still where it ends. */
  const pan = (/** @type {number} */ x) => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    if (max <= 0) return;
    const left = ((printable - x) / width) * strip.clientWidth;
    scroller.scrollLeft = -Math.min(max, left); // RTL: 0 is the right end
  };
  // Tearing the printout off reprints it on its own clock; wait for it.
  const busy = () =>
    strip.classList.contains('strip--fresh') ||
    paper()?.playState === 'running';

  const update = (/** @type {number} */ now) => {
    frame = 0;
    if (done) return;
    const headX = headAt(scrollY);
    if (headX >= penX) complete = true;
    // Reduced motion has nothing to print: the strip stays as it is.
    target = complete || length === 0 ? penX : headX;
    if (printed !== target && !busy()) {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      const gap = target - printed;
      const step = Math.max(
        PAPER_SPEED * dt,
        Math.abs(gap) * Math.min(1, dt / CATCH_UP),
      );
      printed =
        gap > 0
          ? Math.min(target, printed + step)
          : Math.max(target, printed - step);
      print();
    }
    const at = Math.min(headX, printed);
    const index = beatAt(at);
    if (index !== selected) select(index);
    pan(at);
    if (folding && printed >= penX && !writing()) return finish();
    const next = beats[focusNext];
    if (next && peaks[focusNext] <= printed) {
      focusNext = -1;
      next.focus({ preventScroll: true });
    }
    if (printed !== target) {
      last = now;
      frame = requestAnimationFrame(update);
    } else {
      last = 0;
    }
  };
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  const measure = () => {
    tops = stops.map((stop) => stop.getBoundingClientRect().top + scrollY);
    head.style.strokeWidth = `${(1.3 * strip.clientWidth) / width}px`;
    kick();
  };

  /** Scrolls to a stop: 0 is the landing, then one per beat. */
  const glide = (/** @type {number} */ stop) => {
    const top = tops[stop];
    if (top === undefined) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
    kick();
  };
  /** Scrolls to a beat. @param {number} index */
  const go = (index) => glide(index + 1);

  /**
   * The whole timeline is out: the reel folds away. The stops and the
   * pinned view go, and the page scrolls up by the same height in the same
   * frame, so nothing on screen moves. strip.js takes the strip, still
   * showing the beat the reel ended on.
   */
  const finish = () => {
    done = true;
    cancelAnimationFrame(frame);
    printed = penX;
    target = penX;
    print();
    head.remove();
    // The letter finishes and comes home before it's measured.
    dispatchEvent(new Event('reel:fold'));
    strip.dataset.shown = String(selected);
    select(-1);
    beats.forEach((beat, i) => {
      beat.tabIndex = i === 0 ? 0 : -1;
    });
    const at = (/** @type {Element | null} */ el) =>
      (el?.getBoundingClientRect().top ?? 0) + scrollY;
    const letter = document.querySelector('.letter');
    const y = scrollY;
    const before = at(letter);
    root.classList.remove('reel-on');
    scrollTo({ top: y - (before - at(letter)), behavior: 'auto' });
    // From here on the Back button returns to where the reader left off.
    history.scrollRestoration = 'auto';
    // A link that opened on a moment has been read through; strip.js
    // shouldn't hold it.
    history.replaceState(
      history.state,
      '',
      location.pathname + location.search,
    );
    dispatchEvent(new Event('reel:done'));
  };
  /**
   * Once the whole timeline is out, the reader's next move folds it: any
   * wheel, key or touch, a scroll back up, or the page coming to rest. Not
   * only at rest: a scroll past the end and straight back would otherwise
   * carry the reader back into the reel.
   */
  let hurried = false; // the reader moved on while the letter was writing
  const foldNow = () => {
    if (!complete || done) return;
    // Mid-sentence, the letter finishes first; the reel folds once it has.
    if (writing()) {
      hurried = true;
      dispatchEvent(new Event('reel:hurry'));
    } else finish();
  };
  // Done writing: fold if the reader moved on meanwhile, or the page came to
  // rest at the end. (Never mid-fling: the fold's scroll would stop it.)
  addEventListener('reel:written', () => {
    if (!complete || done) return;
    if (hurried) finish();
    else if (folding) kick();
  });

  // The pull. Once a scroll comes to rest (fingers off the screen, any
  // fling spent) between two stops, the page glides on to the next stop
  // the way it was going; a nudge of a few pixels falls back. Past the last
  // stop is the letter, which scrolls freely.
  let anchor = 0; // the stop the page last rested on
  let lastY = scrollY;
  let down = true; // the way the page last moved
  let touching = false;
  let lifted = false; // the finger is off and the fling may still be going
  let settling = 0;
  let input = 0; // when the wheel or a key last moved the page
  /** @param {number} delay ms */
  const settleLater = (delay) => {
    clearTimeout(settling);
    settling = window.setTimeout(settle, delay);
  };
  const settle = () => {
    clearTimeout(settling);
    lifted = false;
    if (done || touching || !tops.length) return;
    // A wheel still spinning, or a key still held: wait for it to stop.
    const quiet = performance.now() - input;
    if (quiet < QUIET) return settleLater(QUIET - quiet + 10);
    const y = scrollY;
    // The whole timeline is out (the reader is at the last beat or past
    // it, or has been): fold once the pen has caught up.
    if (complete || y >= tops[tops.length - 1] - 1) {
      folding = true;
      if (printed >= penX && !writing()) finish();
      else kick();
      return;
    }
    const near = tops.findIndex((top) => Math.abs(top - y) < 2);
    if (near >= 0) {
      anchor = near;
      return;
    }
    if (Math.abs(y - tops[anchor]) < NUDGE) return glide(anchor);
    const ahead = tops.findIndex((top) => top > y);
    glide(down ? ahead : ahead - 1);
  };
  const ends = 'onscrollend' in window;
  addEventListener(
    'scroll',
    () => {
      if (scrollY !== lastY) down = scrollY > lastY;
      lastY = scrollY;
      if (tops.length && scrollY >= tops[tops.length - 1] - 1) complete = true;
      // Into the letter while it's still writing: it finishes at once and
      // the sheet slides home, so it never scrolls by half-written.
      if (tops.length && scrollY > tops[tops.length - 1] + NUDGE && writing()) {
        dispatchEvent(new Event('reel:hurry'));
      }
      // A scroll bar dragged back up sends no wheel events.
      if (!down && !touching) foldNow();
      kick();
      // Without scrollend, the scroll has ended once it goes quiet. A
      // fling after the finger lifts is waited out the same way, so the
      // pull never cuts it short.
      if (!ends || lifted) settleLater(150);
    },
    { passive: true },
  );
  if (ends) addEventListener('scrollend', settle);
  for (const type of ['wheel', 'keydown']) {
    addEventListener(
      type,
      () => {
        input = performance.now();
        foldNow();
      },
      { passive: true },
    );
  }
  addEventListener(
    'touchstart',
    () => {
      touching = true;
      foldNow();
    },
    { passive: true },
  );
  for (const type of ['touchend', 'touchcancel']) {
    addEventListener(
      type,
      () => {
        touching = false;
        lifted = true;
        settleLater(150);
      },
      { passive: true },
    );
  }

  /** @type {Record<string, (from: number) => number>} */
  const KEYS = {
    ArrowRight: (from) => from + 1,
    ArrowLeft: (from) => from - 1,
    Home: () => 0,
    End: () => beats.length - 1,
  };
  strip.addEventListener('keydown', (event) => {
    const from = indexOf(event.target);
    const move = KEYS[event.key];
    if (done || from < 0 || !move) return;
    event.preventDefault();
    const to = Math.max(0, Math.min(beats.length - 1, move(from)));
    focusNext = to;
    go(to);
  });

  // The eggs' year steps scroll to the beat. (A tear lets go with -1, which
  // means nothing here: the scroll keeps its beat.)
  strip.addEventListener('strip:hold', (event) => {
    const index = /** @type {CustomEvent<number>} */ (event).detail;
    if (!done && index >= 0) go(index);
  });

  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(view);
  print();
  measure();
})();
