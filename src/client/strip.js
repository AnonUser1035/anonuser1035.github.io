// @ts-check
/*
 * Rhythm strip selection. Hover, focus or tap shows a beat: the dot moves to
 * its R peak and the caption shows its milestone. Leaving the strip and its
 * caption, tabbing past them, or tapping elsewhere brings back the hint.
 *
 * Clicking a beat (or tapping it, or Enter) holds it: the pen retraces it in
 * crimson at paper speed, the caption stays while the pointer or focus moves
 * on, so its links can be followed, and the address names the moment
 * (/#nature-bme), so a link to it opens on that beat. Click it again, press
 * Escape, or click elsewhere to let go. Inlined into the page.
 *
 * For keyboards and screen readers the strip is a listbox with one tab stop:
 * arrow keys move between beats and Home/End jump to the ends. Each beat is
 * read once, from its label, with its position. Tab carries on into the
 * caption's links.
 */
function startStrip() {
  const strip = document.querySelector('.strip');
  const box = document.querySelector('.caption-box');
  const current = document.querySelector('.caption-current');
  const hint = document.querySelector('.caption-hint');
  if (
    !(strip instanceof HTMLElement) ||
    !(box instanceof HTMLElement) ||
    !current ||
    !(hint instanceof HTMLElement)
  ) {
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const MM_PER_SECOND = 25;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = strip.querySelector('.strip-svg');
  const marks = strip.querySelector('.strip-marks');
  const ink = strip.querySelector('.strip-ink');
  const trace = strip.querySelector('.strip-trace');
  const defs = strip.querySelector('defs');
  const height = (svg?.getAttribute('viewBox') ?? '').split(' ')[3];
  const beats = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-beat'),
  ]);
  // The hint first, then one sizer per beat.
  const sizers = document.querySelectorAll('.caption-sizer');
  const marker = document.createElementNS(NS, 'circle');
  marker.setAttribute('class', 'strip-marker');
  marker.setAttribute('r', '1');
  let shown = -1;
  let held = -1;
  /** @type {Element[]} the held beat's crimson copy and its clip */
  let mark = [];
  let clips = 0;

  /** @param {Element | undefined} beat */
  const armed = (beat) =>
    !!beat && getComputedStyle(beat).visibility === 'visible';
  /** @param {EventTarget | null} target */
  const indexOf = (target) =>
    beats.indexOf(/** @type {HTMLElement} */ (target));
  /** The strip and its caption act as one: @param {EventTarget | null} node */
  const within = (node) =>
    node instanceof Node && (strip.contains(node) || box.contains(node));

  /** @param {number} index Beat to show, or -1 for none. */
  const show = (index) => {
    if (index === shown) return;
    beats[shown]?.setAttribute('aria-selected', 'false');
    shown = index;
    const beat = beats[index];
    if (!beat) {
      marker.remove();
      current.textContent = '';
      hint.hidden = false;
      return;
    }
    beat.setAttribute('aria-selected', 'true');
    marker.setAttribute('cx', beat.dataset.x ?? '0');
    marker.setAttribute('cy', strip.dataset.markerY ?? '0');
    marks?.append(marker);
    current.innerHTML = sizers[index + 1].innerHTML;
    hint.hidden = true;
  };
  /** Back to the held beat, or the hint. */
  const rest = () => show(held);

  /**
   * The pen draws the beat over in crimson, from its P wave to the end of
   * its T wave, at paper speed.
   * @param {HTMLElement} beat
   */
  const retrace = (beat) => {
    if (!trace || !ink) return [];
    const from = Number(beat.dataset.p);
    const to = Number(beat.dataset.t);
    const clip = document.createElementNS(NS, 'clipPath');
    clip.id = `strip-hold-${clips++}`;
    const reveal = document.createElementNS(NS, 'rect');
    reveal.setAttribute('class', 'strip-hold-reveal');
    reveal.setAttribute('x', String(from));
    reveal.setAttribute('y', '0');
    reveal.setAttribute('width', String(to - from));
    reveal.setAttribute('height', height);
    clip.append(reveal);
    defs?.append(clip);
    const copy = trace.cloneNode();
    if (!(copy instanceof Element)) return [];
    copy.setAttribute('class', 'strip-hold');
    copy.setAttribute('clip-path', `url(#${clip.id})`);
    ink.append(copy);
    if (!reduced.matches) {
      reveal.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
        duration: ((to - from) / MM_PER_SECOND) * 1000,
        fill: 'forwards',
      });
    }
    return [copy, clip];
  };
  /** @param {Element[]} pair */
  const fade = ([copy, clip]) => {
    const gone = () => {
      copy?.remove();
      clip?.remove();
    };
    if (!copy || reduced.matches) return gone();
    copy.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 500,
      fill: 'forwards',
    }).onfinish = gone;
  };

  /** @param {number} index Beat to hold, or -1 to let go. */
  const hold = (index) => {
    if (index === held) return;
    beats[held]?.classList.remove('strip-beat--held');
    fade(mark);
    held = index;
    const beat = beats[index];
    beat?.classList.add('strip-beat--held');
    mark = beat ? retrace(beat) : [];
    try {
      history.replaceState(
        history.state,
        '',
        beat ? `#${beat.dataset.id}` : location.pathname + location.search,
      );
    } catch {}
  };

  // Touch pointers show on tap (click), so dragging the strip to scroll
  // never changes the caption.
  strip.addEventListener('pointerover', (event) => {
    const index = indexOf(event.target);
    if (index >= 0 && event.pointerType !== 'touch') show(index);
  });
  for (const el of [strip, box]) {
    el.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch' && !within(event.relatedTarget)) {
        rest();
      }
    });
    el.addEventListener('focusout', (event) => {
      if (!within(event.relatedTarget)) rest();
    });
  }
  strip.addEventListener('focusin', (event) => {
    const index = indexOf(event.target);
    if (index < 0) return;
    // Roving tab stop: Tab comes back to the beat focused last.
    for (const beat of beats) beat.setAttribute('tabindex', '-1');
    beats[index].setAttribute('tabindex', '0');
    show(index);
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
    if (from < 0 || !move) return;
    event.preventDefault();
    const to = Math.max(0, Math.min(beats.length - 1, move(from)));
    // A beat the pen hasn't printed yet is hidden and refuses focus.
    beats[to].focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || held < 0) return;
    hold(-1);
    show(indexOf(document.activeElement));
  });

  let touch = false;
  strip.addEventListener('pointerdown', (event) => {
    touch = event.pointerType === 'touch';
  });
  strip.addEventListener('click', (event) => {
    const index = indexOf(event.target);
    if (index < 0) return;
    show(index);
    if (index !== held) return hold(index);
    hold(-1);
    // Nothing hovers on a touch screen, so letting go shows the hint.
    if (touch && event.detail > 0) show(-1);
  });

  // A click or tap elsewhere lets go: one that starts and ends outside the
  // strip and its caption. Scrolling the page cancels the pointer instead.
  let away = Number.NaN;
  document.addEventListener('pointerdown', (event) => {
    away = within(event.target) ? Number.NaN : event.pointerId;
  });
  document.addEventListener('pointercancel', () => {
    away = Number.NaN;
  });
  document.addEventListener('pointerup', (event) => {
    if (event.pointerId !== away) return;
    away = Number.NaN;
    hold(-1);
    rest();
  });

  // Easter eggs hold beats with this event (-1 lets go). Beats the pen
  // hasn't printed yet stay unselectable.
  strip.addEventListener('strip:hold', (event) => {
    const index = /** @type {CustomEvent<number>} */ (event).detail;
    if (index === -1) {
      hold(-1);
      show(-1);
    } else if (armed(beats[index])) {
      show(index);
      hold(index);
    }
  });

  // A link to a moment holds its beat as soon as the pen has printed it.
  const linked = () =>
    beats.findIndex((beat) => `#${beat.dataset.id}` === location.hash);
  const open = () => {
    const index = linked();
    const beat = beats[index];
    if (!beat) return;
    const go = () => {
      if (shown < 0) show(index);
      hold(index);
    };
    if (armed(beat)) go();
    else beat.addEventListener('animationend', go, { once: true });
  };
  // The dev reel hands over still showing the beat it ended on.
  const handed = Number(strip.dataset.shown ?? -1);
  if (handed >= 0) show(handed);
  open();
  addEventListener('hashchange', () => {
    if (linked() >= 0) return open();
    hold(-1);
    rest();
  });

  // Phones: the strip sits in a sideways scroller that opens on the most
  // recent beats. While the trace prints, the paper runs under a pen that
  // holds still where it will come to rest, so the view starts on the
  // oldest beat and ends at the right end as before, or stops on the beat a
  // link named. Touching, scrolling or focusing the strip hands it back to
  // the reader. Under reduced motion nothing prints, so nothing pans.
  const scroller = strip.parentElement;
  const reveal = strip.querySelector('.strip-reveal');
  const effect = reveal?.getAnimations?.()[0]?.effect;
  const viewBox = svg?.getAttribute('viewBox');
  if (
    scroller &&
    reveal &&
    effect &&
    viewBox &&
    scroller.scrollWidth > scroller.clientWidth
  ) {
    // The share of the strip's width that the trace prints across.
    const printed = Number(reveal.getAttribute('width'));
    const share = printed / Number(viewBox.split(' ')[2]);
    const target = beats[linked()];
    const end = target ? Number(target.dataset.x) / printed : 1;
    let frame = 0;
    const ride = () => {
      const timing = effect.getComputedTiming().progress ?? 1;
      const progress = Math.min(end, Number(timing));
      const max = scroller.scrollWidth - scroller.clientWidth;
      const left = (1 - progress) * share * strip.clientWidth;
      // RTL: 0 is the right end and -max the left.
      scroller.scrollLeft = -Math.min(max, left);
      frame = progress < end ? requestAnimationFrame(ride) : 0;
    };
    const stop = () => cancelAnimationFrame(frame);
    for (const type of ['pointerdown', 'wheel', 'focusin']) {
      scroller.addEventListener(type, stop, { passive: true });
    }
    ride();
  }
}
// The dev reel (reel.js) has the strip until the reader has scrolled
// through it; then this takes over.
if (document.documentElement.classList.contains('reel-on')) {
  addEventListener('reel:done', startStrip, { once: true });
} else {
  startStrip();
}
