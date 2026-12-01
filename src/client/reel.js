// @ts-check
/*
 * The homepage opens as a reel: the rhythm strip, before strip.js has it.
 * It begins with an opening that plays by itself (see below), then the
 * page's scroll prints the strip. The name, strip and caption stay pinned
 * while the pen draws the trace, and each beat's caption comes up as the
 * pen passes its R peak. Every beat is a stop, and the reader moves between
 * them by gesture, not distance: a wheel gesture, a swipe or a page key
 * moves exactly one beat however far it would have scrolled, and one big
 * enough to mean "all of it" (a long fling, End) carries straight through
 * to the letter. The scroll bar still scrolls; when it lets go between two
 * stops, the page glides on to the next one the way it was going. Until the
 * reader has reached the last beat once, the pen follows the scroll both
 * ways, so going back takes the trace back with it.
 *
 * The print is the strip's own CSS animations, paused and moved to the pen.
 * Under reduced motion there are none, so the strip is already printed and
 * scrolling only moves the selection. A sudden jump (End, a run straight
 * through) prints quickly up to where the page lands.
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
  // Says each beat for screen readers as the reel reaches it, while the
  // reel runs; the usual page has no live region.
  const say = document.querySelector('.reel-say');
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
  say?.setAttribute('aria-live', 'polite');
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
  const width = Number(strip.dataset.width);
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

  /** A trace as points, to put the pen on it: M x y, then relative lines. */
  const line = (/** @type {string} */ d) => {
    const numbers = d.match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number) ?? [0, 0];
    const xs = [numbers[0]];
    const ys = [numbers[1]];
    for (let i = 2; i + 1 < numbers.length; i += 2) {
      xs.push(xs[xs.length - 1] + numbers[i]);
      ys.push(ys[ys.length - 1] + numbers[i + 1]);
    }
    return { xs, ys };
  };
  /** Where a trace is at x mm. */
  const yOn = (
    /** @type {{xs: number[], ys: number[]}} */ { xs, ys },
    /** @type {number} */ x,
  ) => {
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
  const traceLine = line(trace.getAttribute('d') ?? '');
  const traceY = (/** @type {number} */ x) => yOn(traceLine, x);

  // The pen while it prints: the size of the resting pen dot, at the
  // trace's leading edge.
  const head = document.createElementNS(NS, 'path');
  head.setAttribute('class', 'reel-head');
  ink.append(head);
  // The shown beat stands out in heavier ink: a copy of the trace, clipped
  // to the beat and to what the pen has printed (the trace's own clip).
  // reel.js and strip.js share it.
  const lift = (() => {
    const found = strip.querySelector('.strip-lift');
    if (found) return found;
    const trace = strip.querySelector('.strip-trace');
    const group = document.createElementNS(NS, 'g');
    group.setAttribute('class', 'strip-lift');
    group.setAttribute('clip-path', 'url(#strip-reveal)');
    group.setAttribute('visibility', 'hidden');
    const clip = document.createElementNS(NS, 'clipPath');
    clip.id = 'strip-lift-clip';
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('y', '0');
    rect.setAttribute('height', strip.dataset.height ?? '');
    clip.append(rect);
    const copy = document.createElementNS(NS, 'path');
    copy.setAttribute('d', trace?.getAttribute('d') ?? '');
    copy.setAttribute('clip-path', 'url(#strip-lift-clip)');
    group.append(clip, copy);
    trace?.after(group);
    return group;
  })();
  /** @param {HTMLElement | undefined} beat The beat to lift, or none. */
  const liftTo = (beat) => {
    lift.setAttribute('visibility', beat ? 'visible' : 'hidden');
    const rect = lift.querySelector('rect');
    if (!beat || !rect) return;
    // From its P wave to the end of its T wave, a little either side.
    const from = Number(beat.dataset.p) - 0.4;
    rect.setAttribute('x', String(from));
    rect.setAttribute('width', String(Number(beat.dataset.t) + 0.4 - from));
  };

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
  /** The opening, while it plays (see below). */
  /** @type {null | {phase: 'beats' | 'pull' | 'done', x: number, beat: number, start: number, pullAt: number, pullFor: number, from: Camera, now: Camera, fast: boolean, raf: number}} */
  let opening = null;
  /** @typedef {{s: number, cx: number, y: number, h: number}} Camera */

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

  const cueText = box.querySelector('.caption-cue');
  /**
   * Writes the caption in, a word at a time (caption.js): the shown beat's,
   * the cue, or none. From the fold on, strip.js has it.
   */
  const caption = () => {
    if (done) return;
    const from =
      shown >= 0
        ? sizers[shown]
        : root.classList.contains('reel-cue')
          ? cueText
          : null;
    box.dispatchEvent(
      new CustomEvent('caption:show', { detail: { from, pace: 'write' } }),
    );
  };
  /** @param {number} index Beat to show in the caption, or -1 for none. */
  const show = (index) => {
    if (index === shown) return;
    beats[shown]?.setAttribute('aria-selected', 'false');
    shown = index;
    const beat = beats[index];
    liftTo(beat);
    beat?.setAttribute('aria-selected', 'true');
    caption();
  };
  /**
   * Before the first beat, once the opening has played, the caption says
   * how to go on (reel-cue on the root).
   */
  const cue = () => {
    root.classList.toggle(
      'reel-cue',
      selected < 0 && !done && (!opening || opening.phase === 'done'),
    );
    caption();
  };
  /** The beat the scroll is on: it holds the caption and the tab stop. */
  const select = (/** @type {number} */ index) => {
    beats[selected]?.classList.remove('strip-beat--held');
    selected = index;
    cue();
    const beat = beats[index];
    if (beat) {
      beat.classList.add('strip-beat--held');
      for (const other of beats) other.tabIndex = -1;
      beat.tabIndex = 0;
    }
    show(index);
    if (say) say.textContent = beat && !done ? sizers[index].textContent : '';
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
    // The opening has the pen until it reaches the strip.
    if (opening && opening.phase !== 'done' && opening.x < 0) return;
    const headX = headAt(scrollY);
    if (headX >= penX) complete = true;
    // Reduced motion has nothing to print: the strip stays as it is.
    target = complete || length === 0 ? penX : headX;
    if (printed !== target && !busy()) {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      const gap = target - printed;
      // Coming out of the opening, the pen keeps to paper speed.
      const paced = opening && opening.phase !== 'done' && !opening.fast;
      const step = paced
        ? PAPER_SPEED * dt
        : Math.max(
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
    if (!opening || opening.phase === 'done') {
      head.style.strokeWidth = `${(1.3 * strip.clientWidth) / width}px`;
    }
    kick();
  };

  let glidingTo = -1; // the stop a glide is on its way to
  /** Scrolls to a stop: 0 is the landing, then one per beat. */
  const glide = (/** @type {number} */ stop) => {
    const top = tops[stop];
    if (top === undefined) return;
    glidingTo = Math.abs(scrollY - top) < 1 ? -1 : stop;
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
    root.classList.remove('reel-rushing');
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
    say?.remove();
    scrollTo({ top: y - (before - at(letter)), behavior: 'auto' });
    // From here on the Back button returns to where the reader left off.
    history.scrollRestoration = 'auto';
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
    glidingTo = -1;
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
      root.classList.remove('reel-rushing');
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

  // Moving the reel. One gesture, one beat: a wheel gesture, a swipe or a
  // page key moves to the next stop or the one before, however far it
  // would have scrolled. A gesture big enough to mean "all of it" carries
  // straight through: on to the letter, or back to the start. Once the
  // timeline is out, the next move folds the reel instead (foldNow) and
  // scrolls the page as usual.
  const GAP = 140; // ms of wheel silence that ends a gesture
  // A swipe carries through if it's let go still moving fast, over a long
  // way or very fast over a fair one: px/ms and share of the screen.
  const FLINGS = [
    [1.2, 0.45],
    [2, 0.2],
  ];
  /** px of wheel in one gesture that carries through. */
  const far = () => Math.max(1800, 2 * innerHeight);
  /** The stop the page is at, or nearest. */
  const nearest = () => {
    let best = 0;
    tops.forEach((top, k) => {
      if (Math.abs(top - scrollY) < Math.abs(tops[best] - scrollY)) best = k;
    });
    return best;
  };
  const step = (/** @type {number} */ dir) => {
    if (done || !tops.length) return;
    if (opening && opening.phase !== 'done') return skip();
    const from = glidingTo >= 0 ? glidingTo : nearest();
    const to = Math.max(0, Math.min(tops.length - 1, from + dir));
    if (to !== from) glide(to);
  };
  /** All the way: the letter writes no more until the reel comes to rest. */
  const fly = (/** @type {number} */ dir) => {
    if (done || !tops.length) return;
    if (opening && opening.phase !== 'done') skip();
    root.classList.add('reel-rushing');
    if (writing()) dispatchEvent(new Event('reel:hurry'));
    glide(dir > 0 ? tops.length - 1 : 0);
  };

  let gesture = {
    last: -Infinity,
    dir: 0,
    sum: 0,
    peak: 0,
    prev: 0,
    far: false,
  };
  addEventListener(
    'wheel',
    (event) => {
      input = performance.now();
      // The rest of a gesture that ran all the way through is spent on
      // the way, so the letter opens at its top.
      const spent = gesture.far && input - gesture.last < GAP;
      if (spent) {
        gesture.last = input;
        if (done || complete) event.preventDefault();
      }
      if (done || event.ctrlKey) return; // (ctrl: a pinch to zoom)
      if (complete) return foldNow();
      const unit =
        event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1;
      const dy = (event.deltaY ?? 0) * unit;
      if (Math.abs(dy) < Math.abs(event.deltaX ?? 0)) return;
      event.preventDefault();
      if (!dy) return;
      const now = performance.now();
      const size = Math.abs(dy);
      const dir = Math.sign(dy);
      // A new gesture: after a pause, the other way, or a fresh push once
      // the last one's momentum has died down.
      const g = gesture;
      const fresh =
        now - g.last > GAP ||
        dir !== g.dir ||
        (g.prev < g.peak * 0.4 && size > g.prev * 1.6 && size > 12);
      if (fresh)
        gesture = { last: now, dir, sum: 0, peak: 0, prev: 0, far: false };
      gesture.last = now;
      gesture.sum += size;
      gesture.peak = Math.max(gesture.peak, size);
      gesture.prev = size;
      if (fresh) step(dir);
      if (!gesture.far && gesture.sum > far()) {
        gesture.far = true;
        fly(dir);
      }
    },
    { passive: false },
  );

  /** @type {{y: number, dir: number, trail: Array<[number, number]>} | null} */
  let finger = null;
  addEventListener(
    'touchstart',
    (event) => {
      touching = true;
      foldNow();
      const touch = event.touches?.[0];
      finger =
        !done && touch && event.touches.length === 1
          ? {
              y: touch.clientY,
              dir: 0,
              trail: [[event.timeStamp, touch.clientY]],
            }
          : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (event) => {
      if (done || !finger) return;
      if (event.touches.length !== 1) {
        finger = null; // a pinch
        return;
      }
      event.preventDefault();
      const y = event.touches[0].clientY;
      const now = event.timeStamp;
      finger.trail.push([now, y]);
      while (finger.trail.length > 2 && now - finger.trail[0][0] > 100) {
        finger.trail.shift();
      }
      if (!finger.dir && Math.abs(finger.y - y) > 18) {
        finger.dir = Math.sign(finger.y - y);
        step(finger.dir);
      }
    },
    { passive: false },
  );
  for (const type of ['touchend', 'touchcancel']) {
    addEventListener(
      type,
      (event) => {
        touching = false;
        lifted = true;
        settleLater(150);
        // Let go fast and far, still moving: all of it.
        if (finger?.dir && !done) {
          const [t0, y0] = finger.trail[0];
          const [t1, y1] = finger.trail[finger.trail.length - 1];
          const speed = (y0 - y1) / Math.max(1, t1 - t0);
          const reach = Math.abs(finger.y - y1) / innerHeight;
          if (
            event.timeStamp - t1 < 100 &&
            Math.sign(speed) === finger.dir &&
            FLINGS.some(([fast, far]) => Math.abs(speed) > fast && reach > far)
          ) {
            fly(finger.dir);
          }
        }
        finger = null;
      },
      { passive: true },
    );
  }

  addEventListener('keydown', (event) => {
    input = performance.now();
    if (done) return;
    if (complete) return foldNow();
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    const key = event.key;
    const space = key === ' ';
    const dir =
      key === 'ArrowDown' ||
      key === 'PageDown' ||
      key === 'End' ||
      (space && !event.shiftKey)
        ? 1
        : key === 'ArrowUp' || key === 'PageUp' || key === 'Home' || space
          ? -1
          : 0;
    if (!dir || (space && event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    if (key === 'End' || key === 'Home') fly(dir);
    else step(dir);
  });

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

  // The opening (reel-intro on the root, from reel-on.js). Before the
  // timeline, the pen prints three beats on paper blown up to fill the
  // screen, and with each one the letter's frame is written (drafts.js):
  // the greeting, how to reach Ryan, the signature. Then the paper pulls
  // back to its usual size while the pen prints on, and the reel begins.
  // The three beats are the lead-in (ecg.ts): one signal with the strip's,
  // printed before the strip starts, so they slide off its left edge as the
  // paper pulls back. Any move skips ahead to the end of it.
  const introTrace = strip.querySelector('.strip-intro');
  const introReveal = strip.querySelector('.strip-intro-reveal');
  const viewBox = svg.getAttribute('viewBox') ?? '';
  const [introStart = 0, ...introPeaks] = (
    introTrace?.getAttribute('data-intro') ?? ''
  )
    .split(' ')
    .map(Number);
  const introLine = line(introTrace?.getAttribute('d') ?? '');
  const CROP = { y: Number(strip.dataset.baseline) - 15, h: 20 }; // mm
  const INTRO_HEIGHT = 0.42; // of the window, at most
  const INTRO_SPAN = 34; // mm of paper across the screen, at least
  const PULL = 1500; // ms for the paper to come back to size
  const SKIP = 400; // ms for it to come back when skipped
  const FRAME = 2; // beats that write: the greeting, then the contact line
  const usual = { s: 0, cx: 0, y: 0, h: Number(viewBox.split(' ')[3]) };
  let sizes = { s0: 1, s1: 1, shown: 1 };
  /** The paper's usual scale and the opening's (px/mm), and its width. */
  const resize = () => {
    root.classList.remove('reel-intro');
    const natural = strip.clientWidth;
    root.classList.add('reel-intro');
    const shown = scroller.clientWidth;
    sizes = {
      s1: natural / width,
      shown,
      s0: Math.min((INTRO_HEIGHT * innerHeight) / CROP.h, shown / INTRO_SPAN),
    };
    usual.s = sizes.s1;
  };
  /** Points the camera: scale, left edge and the band of paper shown. */
  const film = (/** @type {Camera} */ c) => {
    const ink = (c.s / sizes.s1) ** 0.55;
    strip.style.height = `${c.h * c.s}px`;
    svg.setAttribute('viewBox', `${c.cx} ${c.y} ${sizes.shown / c.s} ${c.h}`);
    strip.style.setProperty('--ink', String(ink));
    head.style.strokeWidth = `${1.3 * sizes.s1 * ink}px`;
  };
  /** Close up, keeping the pen three quarters of the way across. */
  const closeUp = (/** @type {number} */ x) => ({
    s: sizes.s0,
    cx: Math.max(introStart - 1, x - (0.78 * sizes.shown) / sizes.s0),
    y: CROP.y,
    h: CROP.h,
  });
  const lerp = (
    /** @type {number} */ a,
    /** @type {number} */ b,
    /** @type {number} */ t,
  ) => a + (b - a) * t;
  const ease = (/** @type {number} */ t) =>
    t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const inkTo = (/** @type {number} */ x) => {
    introReveal?.setAttribute('width', String(Math.max(0, x - introStart + 1)));
    if (x < 0)
      head.setAttribute(
        'd',
        `M${x.toFixed(2)} ${yOn(introLine, x).toFixed(2)}h0`,
      );
  };
  const beatOfFrame = (/** @type {number} */ k) => {
    dispatchEvent(new CustomEvent('reel:beat', { detail: k - FRAME - 1 }));
  };
  const pull = (/** @type {number} */ now, /** @type {number} */ ms) => {
    if (!opening) return;
    opening.phase = 'pull';
    opening.pullAt = now;
    opening.pullFor = ms;
    opening.from = opening.now;
  };
  /** The paper is back to size: the reel proper. */
  const land = () => {
    if (!opening) return;
    opening.phase = 'done';
    cancelAnimationFrame(opening.raf);
    inkTo(0);
    strip.style.height = '';
    strip.style.removeProperty('--ink');
    svg.setAttribute('viewBox', viewBox);
    root.classList.remove('reel-intro', 'reel-intro-set');
    measure();
    pan(Math.min(headAt(scrollY), printed));
    cue();
  };
  const roll = (/** @type {number} */ now) => {
    const o = opening;
    if (!o || o.phase === 'done') return;
    o.raf = requestAnimationFrame(roll);
    if (!o.start) o.start = now;
    if (!o.fast) {
      o.x = Math.min(0, introStart + ((now - o.start) / 1000) * PAPER_SPEED);
    }
    // On the strip the reel's own print has the pen.
    const at = o.x < 0 ? o.x : printed;
    while (o.beat < FRAME && at >= introPeaks[o.beat]) beatOfFrame(o.beat++);
    if (o.phase === 'beats') {
      // A moment after the last beat, the paper starts back to size.
      if (o.beat === FRAME && at >= introPeaks[FRAME - 1] + 6) pull(now, PULL);
      else film((o.now = closeUp(at)));
    }
    if (o.phase === 'pull') {
      const t = Math.min(1, (now - o.pullAt) / o.pullFor);
      const e = ease(t);
      const { from } = o;
      film(
        (o.now = {
          s: Math.exp(lerp(Math.log(from.s), Math.log(usual.s), e)),
          cx: lerp(from.cx, usual.cx, e),
          y: lerp(from.y, usual.y, e),
          h: lerp(from.h, usual.h, e),
        }),
      );
      if (t >= 1) land();
    }
    inkTo(o.x);
    // At the strip's edge the reel's own print takes the pen on.
    if (o.x >= 0) kick();
  };
  /** Skips to the end of the opening: the frame written, the paper home. */
  const skip = () => {
    const o = opening;
    if (!o || o.phase === 'done') return;
    while (o.beat < FRAME) beatOfFrame(o.beat++);
    o.fast = true;
    o.x = 0;
    pull(performance.now(), SKIP);
    kick();
  };
  if (root.classList.contains('reel-intro')) {
    if (length > 0 && introTrace && introReveal && introPeaks.length >= FRAME) {
      resize();
      const camera = closeUp(introStart);
      opening = {
        phase: 'beats',
        x: introStart,
        beat: 0,
        start: 0,
        pullAt: 0,
        pullFor: PULL,
        from: camera,
        now: camera,
        fast: false,
        raf: 0,
      };
      film(camera);
      inkTo(introStart);
      root.classList.add('reel-intro-set');
      opening.raf = requestAnimationFrame(roll);
      addEventListener('resize', () => {
        if (opening && opening.phase !== 'done') resize();
      });
    } else root.classList.remove('reel-intro');
  }

  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(view);
  print();
  cue();
  measure();
})();
