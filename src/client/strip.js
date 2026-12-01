// @ts-check
/*
 * Rhythm strip selection. Hover, focus or tap shows a beat: it stands out
 * in heavier ink and the caption shows its milestone. Leaving the strip and its
 * caption, tabbing past them, or tapping elsewhere brings back the hint.
 *
 * Clicking a beat (or tapping it, or Enter) holds it: the caption stays
 * while the pointer or focus moves on, so its links can be followed, and
 * every click marks the beat up in pen (marks.js, told of each change of
 * hold by strip:held). Press Escape or click elsewhere to let go. The
 * address never changes. Inlined into the page.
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
  // The paper's width in mm, from the markup: the reel's opening films the
  // strip through its viewBox, so that isn't always the paper's.
  const width = Number(strip.dataset.width);
  const beats = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-beat'),
  ]);
  // The hint first, then one sizer per beat.
  const sizers = document.querySelectorAll('.caption-sizer');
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
  // The caption is written in (caption.js): the hint now, at once, in
  // place of the one the page opens with.
  /** @param {Element} from @param {'write' | 'brisk' | 'now'} pace */
  const caption = (from, pace) =>
    box.dispatchEvent(
      new CustomEvent('caption:show', { detail: { from, pace } }),
    );
  hint.hidden = true;
  let shown = -1;
  let held = -1;
  // The reel's last beat was its own kind of held.
  for (const beat of beats) beat.classList.remove('strip-beat--held');

  /** @param {Element | undefined} beat */
  const armed = (beat) =>
    !!beat && getComputedStyle(beat).visibility === 'visible';
  /** @param {EventTarget | null} target */
  const indexOf = (target) =>
    beats.indexOf(/** @type {HTMLElement} */ (target));
  /** The strip and its caption act as one: @param {EventTarget | null} node */
  const within = (node) =>
    node instanceof Node && (strip.contains(node) || box.contains(node));

  /**
   * @param {number} index Beat to show, or -1 for none (the hint).
   * @param {'write' | 'brisk' | 'now'} pace How the caption's written in:
   *   briskly for the reader's own moves.
   */
  const show = (index, pace = 'brisk') => {
    if (index === shown) return;
    beats[shown]?.setAttribute('aria-selected', 'false');
    shown = index;
    const beat = beats[index];
    liftTo(beat);
    beat?.setAttribute('aria-selected', 'true');
    caption(beat ? sizers[index + 1] : hint, pace);
  };
  /** Back to the held beat, or the hint. */
  const rest = () => show(held);

  /** @param {number} index Beat to hold, or -1 to let go. */
  const hold = (index) => {
    if (index === held) return;
    beats[held]?.classList.remove('strip-beat--held');
    held = index;
    beats[index]?.classList.add('strip-beat--held');
    strip.dispatchEvent(new CustomEvent('strip:held', { detail: index }));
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

  // Every click holds: on the held beat it just marks it up again.
  strip.addEventListener('click', (event) => {
    const index = indexOf(event.target);
    if (index < 0) return;
    show(index);
    hold(index);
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

  // Other scripts hold beats with this event (the tear-off lets go with
  // -1). Beats the pen hasn't printed yet stay unselectable.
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

  // The reel hands over still showing the beat it ended on. Once the page
  // has settled, that caption is erased and the hint written in at the
  // reel's pace, so the strip invites a click, unless the reader has
  // already found it.
  const handed = Number(strip.dataset.shown ?? -1);
  if (handed >= 0) {
    show(handed);
    setTimeout(() => {
      const busy =
        held >= 0 ||
        strip.matches(':hover') ||
        box.matches(':hover') ||
        within(document.activeElement);
      if (shown === handed && !busy) show(-1, 'write');
    }, 1600);
  } else caption(hint, 'now');

  // Phones: the strip sits in a sideways scroller that opens on the most
  // recent beats. While the trace prints, the paper runs under a pen that
  // holds still where it will come to rest, so the view starts on the
  // oldest beat and ends at the right end as before. Touching, scrolling or
  // focusing the strip hands it back to the reader. Under reduced motion nothing prints, so nothing pans.
  const scroller = strip.parentElement;
  const reveal = strip.querySelector('.strip-reveal');
  const effect = reveal?.getAnimations?.()[0]?.effect;
  if (
    scroller &&
    reveal &&
    effect &&
    scroller.scrollWidth > scroller.clientWidth
  ) {
    // The share of the strip's width that the trace prints across.
    const printed = Number(reveal.getAttribute('width'));
    const share = printed / width;
    const end = 1;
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
// The reel (reel.js) has the strip until the reader has scrolled through
// it; then this takes over.
if (document.documentElement.classList.contains('reel-on')) {
  addEventListener('reel:done', startStrip, { once: true });
} else {
  startStrip();
}
