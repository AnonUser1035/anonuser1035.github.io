// @ts-check
/*
 * The letter grows up under the reel (reel.js). The page carries every
 * version of the letter at once: each piece written or struck through along
 * the way says when, in data-from and data-until ("beat.step": the beat's
 * index, and the change's place in that beat's list; see
 * src/render/drafts.ts). As the pen passes a beat, reel.js says so
 * (reel:beat), and the letter is written up to that month, one change at a
 * time: the sheet slides so the change is in view under the caption, a line
 * is struck through what it replaces, and the new words come up in the
 * pen's crimson and dry to ink together. The line under the signature
 * keeps the month. Moving on before it's done finishes it at once; going
 * back shows the letter as it was, already dry.
 *
 * The reel's opening writes the letter's frame first, one piece per beat
 * (beats -4 to -2): the greeting, how to reach Ryan, and the signature,
 * which inks itself in with a soft wipe. A run straight through
 * (reel-rushing on the root) shows each beat at once instead of writing it.
 *
 * While it writes, the reel holds off folding (reel-writing on the root,
 * then reel:written). A move that would fold it hurries the writing
 * instead (reel:hurry): the words finish at once and the sheet slides home.
 * When the reel folds (reel:fold) the sheet is back in its place and the
 * letter is today's: CSS hides whatever was struck along the way, which is
 * also all it takes to read today's letter without script.
 */
(() => {
  const root = document.documentElement;
  const frame = document.querySelector('.reel-letter');
  const sheet = document.querySelector('.reel-sheet');
  const dateline = sheet?.querySelector('.dateline');
  if (
    !root.classList.contains('reel-on') ||
    !(frame instanceof HTMLElement) ||
    !(sheet instanceof HTMLElement)
  ) {
    return;
  }
  // The sign-off inks in with a wipe (drafts.css) that leaves no trace.
  const signOff = /** @type {HTMLElement[]} */ ([
    ...sheet.querySelectorAll('.signature, .dateline'),
  ]);
  for (const line of signOff) {
    line.addEventListener('animationend', (event) => {
      if (event.animationName === 'ink-wipe')
        line.classList.remove('is-inking');
    });
  }
  const PACE = 55; // ms between words as they're written
  const BRISK = 26; // the same, for the frame the opening writes
  const STRIKE = 450; // ms for the pen to strike a line through
  const GLIDE = 650; // ms for the sheet to slide (as in drafts.css)
  const HOLD = 700; // ms the beat's changes stay wet before they dry
  const FADE = 56; // px of the sheet that fade under the caption, at most
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /** @param {string | undefined} value "beat.step" */
  const moment = (value) => {
    if (!value) return undefined;
    const [beat, step] = value.split('.').map(Number);
    return { beat, step };
  };
  const revs = /** @type {HTMLElement[]} */ ([
    ...sheet.querySelectorAll('.rev'),
  ]).map((el) => ({
    el,
    from: moment(el.dataset.from),
    until: moment(el.dataset.until),
    quiet: el.classList.contains('rev-quiet'),
  }));

  /** @type {string[]} */
  const dates = JSON.parse(
    (dateline instanceof HTMLElement && dateline.dataset.dates) || '[]',
  );
  // The letter opens dated to its first beat.
  if (dateline && dates.length) dateline.textContent = dates[0];
  /** The sign-off isn't written word by word; it inks itself in. */
  const inks = (/** @type {HTMLElement} */ el) => el.matches('.closing');

  /**
   * Wraps the words a piece writes in spans numbered in order, spaces
   * included so nothing (not even a link's underline) shows before they're
   * written. Pieces written by the same change count on from each other;
   * pieces written later inside it count their own. Returns the count so far.
   */
  /** @type {Map<string, number>} */
  const counts = new Map();
  const split = (/** @type {HTMLElement} */ el) => {
    const key = el.dataset.from ?? '';
    let i = counts.get(key) ?? 0;
    const walk = (/** @type {Node} */ node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE) {
          const parts = (child.textContent ?? '').match(/\s*\S+\s*|\s+/g);
          child.replaceWith(
            ...(parts ?? []).map((part) => {
              const word = document.createElement('span');
              word.className = 'rev-w';
              word.style.setProperty('--i', String(i++));
              word.textContent = part;
              return word;
            }),
          );
        } else if (
          child instanceof HTMLElement &&
          !child.matches('.rev[data-from]')
        ) {
          walk(child);
        }
      }
    };
    walk(el);
    counts.set(key, i);
    return i;
  };
  const words = new Map(
    revs
      .filter((rev) => rev.from && !inks(rev.el))
      .map((rev) => [rev.el, split(rev.el)]),
  );

  // Before the opening, nothing is written yet; without it the letter
  // starts as it was before the first beat.
  let at = root.classList.contains('reel-intro') ? -5 : -1;
  let shift = 0; // px the sheet is slid up
  let done = false; // folded: the usual letter
  let hurrying = false;
  /** @type {number[]} */
  let timers = [];
  /** @type {HTMLElement[]} */
  let wet = [];

  /**
   * Shows the letter as it read at `beat`. While a beat is being written,
   * its own changes wait their turn: what it strikes still stands, and what
   * it writes isn't there yet.
   */
  const show = (/** @type {number} */ beat, writing = false) => {
    for (const { el, from, until, quiet } of revs) {
      const start = from?.beat ?? -1;
      const end = until?.beat ?? Infinity;
      const on =
        (start < beat || (start === beat && !writing)) &&
        (beat < end || (beat === end && (writing || !quiet)));
      el.classList.toggle('rev-on', on);
      el.classList.toggle('rev-struck', on && beat === end && !writing);
      el.classList.remove('rev-pending', 'rev-writing', 'rev-striking');
    }
  };
  /** Slides the sheet up by `y` px, the top of it fading under the caption. */
  const slide = (/** @type {number} */ y, smooth = true) => {
    shift = y;
    const transition = smooth && !reduced.matches ? '' : 'none';
    sheet.style.transition = transition;
    frame.style.transition = transition;
    sheet.style.transform = y ? `translateY(${-y}px)` : '';
    frame.style.setProperty('--fade', `${Math.min(y, FADE)}px`);
  };
  /** How far to slide the sheet so `els` are in view under the caption. */
  const aim = (/** @type {HTMLElement[]} */ els) => {
    const base = sheet.getBoundingClientRect().top;
    let top = Infinity;
    let bottom = -Infinity;
    for (const el of els) {
      for (const rect of el.getClientRects()) {
        top = Math.min(top, rect.top - base);
        bottom = Math.max(bottom, rect.bottom - base);
      }
    }
    if (top === Infinity) return shift;
    const room = innerHeight - frame.getBoundingClientRect().top - 32;
    // In view already: stay. Otherwise move as little as brings all of it
    // into view (clear of the fade), so what was just written stays too.
    const clear = Math.min(shift, FADE);
    if (top - shift >= clear && bottom - shift <= room) return shift;
    const most = top - FADE - 8;
    const y = Math.min(top - shift < clear ? most : bottom - room, most);
    return Math.max(0, Math.round(onLine(y, most, base)));
  };
  /**
   * Moves a cut at `y` (px down the sheet) off the middle of a line: past
   * it if that stays within `most`, else to its top. A line cut through
   * reads as a slice; a whole line fading reads as a fade.
   * @param {number} y @param {number} most @param {number} base
   */
  const onLine = (y, most, base) => {
    const range = document.createRange();
    if (typeof range.getClientRects !== 'function') return y;
    for (const block of sheet.querySelectorAll('p, li')) {
      range.selectNodeContents(block);
      for (const rect of range.getClientRects()) {
        const top = rect.top - base;
        const bottom = rect.bottom - base;
        if (top < y && y < bottom) return bottom <= most ? bottom : top;
      }
    }
    return y;
  };
  /** The pieces a beat writes or strikes. */
  const changes = (/** @type {number} */ beat) =>
    revs.filter((rev) => rev.from?.beat === beat || rev.until?.beat === beat);

  const later = (/** @type {number} */ ms, /** @type {() => void} */ then) => {
    timers.push(window.setTimeout(then, ms));
  };
  const writing = (/** @type {boolean} */ on) => {
    root.classList.toggle('reel-writing', on);
    if (!on) dispatchEvent(new Event('reel:written'));
  };
  const dry = () => {
    for (const el of wet) el.classList.remove('rev-fresh');
    wet = [];
  };
  /** Finishes the beat being written, at once. */
  const stop = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    show(at);
    dry();
    hurrying = false;
  };

  /**
   * Writes a beat's changes into the letter, one after another. False if
   * the beat changes nothing.
   */
  const write = (/** @type {number} */ beat) => {
    show(beat, true);
    /** @type {Map<number, {fresh: HTMLElement[], cut: typeof revs}>} */
    const steps = new Map();
    const step = (/** @type {number} */ n) => {
      const found = steps.get(n) ?? { fresh: [], cut: [] };
      steps.set(n, found);
      return found;
    };
    for (const rev of revs) {
      if (rev.from?.beat === beat) step(rev.from.step).fresh.push(rev.el);
      if (rev.until?.beat === beat) step(rev.until.step).cut.push(rev);
    }
    const order = [...steps.keys()].sort((a, b) => a - b);
    if (!order.length) return false;
    writing(true);
    const next = (/** @type {number} */ k) => {
      if (k === order.length) {
        later(HOLD, () => {
          dry();
          writing(false);
        });
        return;
      }
      const { fresh, cut } =
        /** @type {{fresh: HTMLElement[], cut: typeof revs}} */ (
          steps.get(order[k])
        );
      // The new words take their room (unwritten) so the sheet can aim. The
      // opening's frame is written where it stands.
      for (const el of fresh) el.classList.add('rev-on', 'rev-pending');
      const y = beat < -1 ? 0 : aim([...fresh, ...cut.map((rev) => rev.el)]);
      const glide = y === shift ? 0 : GLIDE * 0.8;
      slide(y);
      later(glide, () => {
        let strikes = 0;
        for (const rev of cut) {
          if (rev.quiet) rev.el.classList.remove('rev-on');
          else {
            rev.el.classList.add('rev-struck', 'rev-striking');
            strikes++;
          }
        }
        later(strikes ? STRIKE : 0, () => {
          let longest = 0;
          for (const el of fresh) {
            el.classList.remove('rev-pending');
            el.classList.add('rev-fresh', 'rev-writing');
            wet.push(el);
            longest = Math.max(longest, words.get(el) ?? 0);
            if (inks(el)) {
              for (const line of signOff) {
                line.classList.remove('is-inking');
                void line.offsetWidth;
                line.classList.add('is-inking');
              }
            }
          }
          const pace = beat < -1 ? BRISK : PACE;
          later(fresh.length ? longest * pace + 250 : 0, () => next(k + 1));
        });
      });
    };
    next(0);
    return true;
  };

  addEventListener('reel:beat', (event) => {
    const beat = /** @type {CustomEvent<number>} */ (event).detail;
    if (done || beat === at) return;
    stop();
    const forward = beat > at;
    at = beat;
    if (dateline && beat >= 0 && dates[beat + 1]) {
      dateline.textContent = dates[beat + 1];
    }
    const rushing = root.classList.contains('reel-rushing');
    if (forward && !reduced.matches && !rushing && write(beat)) return;
    show(beat);
    slide(aim(changes(beat).map((rev) => rev.el)));
    if (root.classList.contains('reel-writing')) writing(false);
  });

  // Hurry: the words finish at once and the sheet slides home, then the
  // reel can fold.
  addEventListener('reel:hurry', () => {
    if (done || hurrying || !root.classList.contains('reel-writing')) return;
    stop();
    hurrying = true;
    const glide = shift && !reduced.matches ? GLIDE : 0;
    slide(0);
    const home = () => {
      hurrying = false;
      writing(false);
    };
    if (glide) later(glide, home);
    else home();
  });

  addEventListener('reel:fold', () => {
    if (done) return;
    stop();
    done = true;
    slide(0, false);
    // However far it got, the page is today's letter from here on, word
    // for word the markup the usual page has.
    if (dateline && dates.length)
      dateline.textContent = dates[dates.length - 1];
    for (const word of sheet.querySelectorAll('.rev-w')) {
      const parent = word.parentNode;
      word.replaceWith(...word.childNodes);
      parent?.normalize();
    }
    for (const line of signOff) line.classList.remove('is-inking');
    root.classList.remove('reel-writing');
  });
  show(at);
})();
