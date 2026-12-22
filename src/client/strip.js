// @ts-check
/*
 * Rhythm strip selection. Hover, focus or tap shows a beat: it stands out
 * in heavier ink and its milestone is captioned underneath. Leaving the strip
 * and its caption, tabbing past them, or tapping elsewhere brings back the
 * hint. strip:shown tells other scripts of each change (marks.js doodles on a
 * beat that's rested on).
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
    !(current instanceof HTMLElement) ||
    !(hint instanceof HTMLElement)
  ) {
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  // The paper's width in mm.
  const width = Number(strip.dataset.width);
  const beats = /** @type {HTMLElement[]} */ ([
    ...strip.querySelectorAll('.strip-beat'),
  ]);
  // The hint first, then one sizer per beat.
  const sizers = document.querySelectorAll('.caption-sizer');
  // The shown beat stands out in heavier ink: a copy of the trace, clipped
  // to the beat and to what the pen has printed (the trace's own clip). Made
  // the first time a beat is shown, so loading doesn't parse a second trace.
  /** @type {SVGGElement | undefined} */
  let lift;
  const makeLift = () => {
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
  };
  /** @param {HTMLElement | undefined} beat The beat to lift, or none. */
  const liftTo = (beat) => {
    if (!beat && !lift) return;
    lift ??= makeLift();
    lift.setAttribute('visibility', beat ? 'visible' : 'hidden');
    const rect = lift.querySelector('rect');
    if (!beat || !rect) return;
    // From its P wave to the end of its T wave, a little either side.
    const from = Number(beat.dataset.p) - 0.4;
    rect.setAttribute('x', String(from));
    rect.setAttribute('width', String(Number(beat.dataset.t) + 0.4 - from));
  };
  let shown = -1;
  let held = -1;
  /** Whether a finger is moving the paper, on a touch screen. */
  let byHand = false;
  // The beat the pointer has moved on to, shown once it has stayed a moment.
  let aim = -1;
  let swap = 0;
  const stay = () => {
    clearTimeout(swap);
    swap = 0;
  };
  const settle = () => {
    stay();
    swap = window.setTimeout(() => show(aim), 120);
  };

  /** @param {Element | undefined} beat */
  const armed = (beat) =>
    !!beat && getComputedStyle(beat).visibility === 'visible';
  /** @param {EventTarget | null} target */
  const indexOf = (target) =>
    beats.indexOf(/** @type {HTMLElement} */ (target));
  /** The strip and its caption act as one: @param {EventTarget | null} node */
  const within = (node) =>
    node instanceof Node && (strip.contains(node) || box.contains(node));

  /** @param {number} index Beat to show, or -1 for none (the hint). */
  const show = (index) => {
    stay();
    if (index === shown) return;
    beats[shown]?.setAttribute('aria-selected', 'false');
    shown = index;
    const beat = beats[index];
    liftTo(beat);
    strip.dispatchEvent(new CustomEvent('strip:shown', { detail: index }));
    if (!beat) {
      current.textContent = '';
      hint.hidden = false;
      return;
    }
    beat.setAttribute('aria-selected', 'true');
    current.innerHTML = sizers[index + 1].innerHTML;
    // Where the beat is along the strip, 0 to 1: the caption sits under it.
    current.style.setProperty('--beat', String(Number(beat.dataset.x) / width));
    hint.hidden = true;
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

  // Fingers tap a beat (click) or drag the paper (below) instead.
  strip.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    stay();
    aim = indexOf(event.target);
    if (aim < 0) return;
    if (shown < 0) show(aim);
    else settle();
  });
  // The way down to a caption can cross other beats, so it keeps until the
  // pointer has stopped heading down.
  let was = [0, 0];
  strip.addEventListener('pointermove', (event) => {
    const [dx, dy] = [event.clientX - was[0], event.clientY - was[1]];
    was = [event.clientX, event.clientY];
    if (swap && dy > 0 && dy * 3 > Math.abs(dx)) settle();
  });
  for (const el of [strip, box]) {
    el.addEventListener('pointerleave', (event) => {
      stay();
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
    byHand = false; // the browser scrolls a focused beat into view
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

  // Phones: the strip sits in a sideways scroller that opens on the most
  // recent beats. While the trace prints, the paper runs under a pen that
  // holds still where it will come to rest, so the view starts on the
  // oldest beat and ends at the right end as before. Touching, scrolling or
  // focusing the strip hands it back to the reader. Under reduced motion
  // nothing prints, so nothing pans.
  const scroller = strip.parentElement;
  const reveal = strip.querySelector('.strip-reveal');
  const effect = reveal?.getAnimations?.()[0]?.effect;
  if (scroller && reveal && effect) {
    // The share of the strip's width that the trace prints across.
    const printed = Number(reveal.getAttribute('width'));
    const share = printed / width;
    let frame = 0;
    const ride = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (max <= 0) return;
      const timing = effect.getComputedTiming().progress ?? 1;
      const progress = Math.min(1, timing);
      const left = (1 - progress) * share * strip.clientWidth;
      // RTL: 0 is the right end and -max the left.
      scroller.scrollLeft = -Math.min(max, left);
      frame = progress < 1 ? requestAnimationFrame(ride) : 0;
    };
    const stop = () => cancelAnimationFrame(frame);
    for (const type of ['pointerdown', 'wheel', 'focusin']) {
      scroller.addEventListener(type, stop, { passive: true });
    }
    ride();
    // Fresh paper prints the same way: back at its left end, then along with
    // the pen, so a phone never sits on the blank end of it.
    strip.addEventListener('strip:print', () => {
      byHand = false;
      ride();
    });
  }

  // Touch screens: dragging the paper reads it. A reading point crosses the
  // screen as the paper goes by, from the last beat at the right end to the
  // first at the left, and the beat under it is shown and held, so one pass
  // reads them all. Each drag picks up from the beat that's showing.
  if (scroller) {
    const peaks = beats.map((beat) => Number(beat.dataset.x));
    const starts = beats.map(
      (beat) => (parseFloat(beat.style.left) / 100) * width,
    );
    const first = peaks[0];
    const last = peaks[peaks.length - 1];
    /** How far along the paper is: 0 at its left end, 1 at its right. */
    const along = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      const at = max > 0 ? 1 + scroller.scrollLeft / max : 1;
      return Math.max(0, Math.min(1, at));
    };
    // As the drag began: how far along the paper was, the reading point (mm),
    // and the scroller's width (turning the phone moves the paper too).
    let from = 1;
    let mm = last;
    let view = 0;
    scroller.addEventListener(
      'pointerdown',
      (event) => {
        byHand = event.pointerType === 'touch';
        from = along();
        mm = peaks[shown] ?? first + from * (last - first);
        view = scroller.clientWidth;
      },
      { passive: true },
    );
    scroller.addEventListener(
      'scroll',
      () => {
        if (!byHand || scroller.clientWidth !== view) return;
        const at = along();
        let point = mm;
        if (at < from) point = first + (at / from) * (mm - first);
        if (at > from) point += ((at - from) / (1 - from)) * (last - mm);
        const index = starts.findLastIndex((start) => start <= point);
        if (index === shown || !armed(beats[index])) return;
        show(index);
        hold(index);
      },
      { passive: true },
    );
  }
}
startStrip();
