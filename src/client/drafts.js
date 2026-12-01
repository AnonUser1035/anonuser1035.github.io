// @ts-check
/*
 * The letter grows up under the reel (reel.js). The page carries every
 * version of the letter at once: each piece written or struck through along
 * the way says when, in data-from and data-until ("beat.step": the beat's
 * index, and the change's place in that beat's list; see
 * src/render/drafts.ts). As the pen passes a beat, reel.js says so
 * (reel:beat), and the letter is written up to that month.
 *
 * Every beat's changes are a run of small moves, one after another: a word
 * written, a line struck through, a paragraph making room. The letter plays
 * them forward as the reel moves on and backward as it goes back, so going
 * back takes the letter back the way it was written: the last word written
 * is the first erased, a struck line lifts off the way it went on, and a
 * paragraph closes up once it's empty. Turning around partway turns the
 * letter around from wherever it got to, and the further it's behind the
 * reel, the faster it goes. Before each change the sheet slides, as little
 * as it must, to bring it into view under the caption. New words come up
 * in the pen's crimson and dry to ink once the beat is written. What a beat
 * strikes through stays struck for that beat, and is erased, last word
 * first, as the next one begins.
 *
 * The reel's opening writes the letter's frame first, a piece per beat
 * (beats -3 and -2): the greeting, then how to reach Ryan. The last beat,
 * Now, ends by signing it: the signature and the line under it ink
 * themselves in with a soft wipe as the portrait fades up, and once that
 * has stood a moment the sheet slides home. A run straight through
 * (reel-rushing on the root) shows each beat at once instead.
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
  if (
    !root.classList.contains('reel-on') ||
    !(frame instanceof HTMLElement) ||
    !(sheet instanceof HTMLElement)
  ) {
    return;
  }
  const PACE = 55; // ms between words, written or erased
  const BRISK = 26; // the same, for the frame the opening writes
  const STRIKE = 450; // ms for the pen to strike a line through, or lift it
  const ROOM = 360; // ms for a paragraph to open or close up (drafts.css)
  const WORD = 150; // ms a word takes to go, before its room does (drafts.css)
  const INK = 2500; // ms the sign-off takes to ink in (drafts.css)
  const BREATH = 250; // ms after each change, before the next
  const GLIDE = 650; // ms for the sheet to slide (as in drafts.css)
  const HOLD = 700; // ms the beat's changes stay wet before they dry
  const SIGNED = 1200; // ms the signed letter stands before it slides home
  const LEFT = 900; // ms for what's left of beats the reel has moved past
  const FADE = 56; // px of the sheet that fade under the caption, at most
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /** @param {string | undefined} value "beat.step" */
  const moment = (value) => {
    if (!value) return undefined;
    const [beat, step] = value.split('.').map(Number);
    return { beat, step };
  };
  /** @typedef {{beat: number, step: number}} Moment */
  /** @typedef {{el: HTMLElement, from?: Moment, until?: Moment, quiet: boolean, block: boolean}} Rev */
  const revs = /** @type {HTMLElement[]} */ ([
    ...sheet.querySelectorAll('.rev'),
  ]).map((el) => ({
    el,
    from: moment(el.dataset.from),
    until: moment(el.dataset.until),
    quiet: el.classList.contains('rev-quiet'),
    // Paragraphs, the list and its works make room before they're written;
    // words written into a line take their room as they come.
    block: !(el instanceof HTMLSpanElement),
  }));
  const closing = sheet.querySelector('.closing');
  /** The sign-off isn't written word by word; it inks itself in. */
  const inks = (/** @type {HTMLElement} */ el) => el === closing;
  const signOff = /** @type {HTMLElement[]} */ ([
    ...sheet.querySelectorAll('.signature, .dateline'),
  ]);
  for (const line of signOff) {
    line.addEventListener('animationend', (event) => {
      if (event.animationName === 'ink-wipe') {
        line.classList.remove('is-inking');
      }
    });
  }
  // The portrait waits, lazily, until the sign-off shows; fetch it once the
  // page has loaded so it's there when the letter is signed.
  const portrait = closing?.querySelector('img');
  addEventListener('load', () => {
    if (portrait instanceof HTMLImageElement) {
      new Image().src = portrait.currentSrc || portrait.src;
    }
  });

  // Each piece's words in spans, spaces included so nothing (not even a
  // link's underline) shows before they're written. A piece's own words
  // leave out those of pieces written later inside it.
  for (const { el, from } of revs) {
    if (!from || inks(el)) continue;
    const walk = (/** @type {Node} */ node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE) {
          const parts = (child.textContent ?? '').match(/\s*\S+\s*|\s+/g);
          child.replaceWith(
            ...(parts ?? []).map((part) => {
              const word = document.createElement('span');
              word.className = 'rev-w';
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
  }
  /** @param {Rev} rev */
  const wordsOf = (rev) =>
    /** @type {HTMLElement[]} */ ([
      ...rev.el.querySelectorAll('.rev-w'),
    ]).filter(
      (word) =>
        !rev.from || word.parentElement?.closest('.rev[data-from]') === rev.el,
    );

  let shift = 0; // px the sheet is slid up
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

  // The moves. Each plays forward or back, at once or in its own time,
  // and says how long it takes.

  /** @type {WeakMap<Element, number>} */
  const later = new WeakMap();
  /** Runs `then` after `ms`, in place of whatever was due for `el`. */
  const after = (
    /** @type {Element} */ el,
    /** @type {number} */ ms,
    /** @type {() => void} */ then,
  ) => {
    clearTimeout(later.get(el));
    later.set(el, window.setTimeout(then, ms));
  };
  const cancel = (/** @type {Element} */ el) => clearTimeout(later.get(el));

  /**
   * A word comes up, or goes. In a line, it takes its room as it comes and
   * gives it back once it's gone, so the words after it move along the way
   * they would under a pen; in a block that's made room, it only fades.
   * @param {HTMLElement} word @param {boolean} on @param {boolean} inline
   * @param {boolean} now
   */
  const put = (word, on, inline, now) => {
    cancel(word);
    if (on) {
      if (word.classList.contains('is-out')) {
        word.classList.remove('is-out');
        if (!now) void word.offsetWidth; // fade up from nothing
      }
      word.classList.remove('is-blank');
      return;
    }
    word.classList.add('is-blank');
    if (!inline) return;
    if (now) word.classList.add('is-out');
    else after(word, WORD, () => word.classList.add('is-out'));
  };

  /**
   * A piece starts to show, its words not yet written: a block opens up to
   * the room it will take; a piece in a line just starts. Or the reverse.
   * @param {Rev} rev @param {boolean} on @param {boolean} now
   */
  const open = (rev, on, now) => {
    const { el, block } = rev;
    const room = block && !inks(el) && !now && !reduced.matches;
    const sized = el.style.height !== '';
    // Where it is now, if it's on its way somewhere.
    const fromHeight = sized ? el.getBoundingClientRect().height : 0;
    const fromMargin = sized ? getComputedStyle(el).marginTop : '0px';
    cancel(el);
    el.style.cssText = '';
    if (on) {
      el.classList.add('rev-on');
      if (inks(el)) el.classList.add('rev-blank');
      else for (const word of wordsOf(rev)) put(word, false, !block, true);
    }
    if (!room) {
      if (!on) el.classList.remove('rev-on');
      return 0;
    }
    const height = on ? el.getBoundingClientRect().height : 0;
    const margin = on ? getComputedStyle(el).marginTop : '0px';
    const start = on
      ? { height: fromHeight, margin: fromMargin }
      : {
          height: sized ? fromHeight : el.getBoundingClientRect().height,
          margin: sized ? fromMargin : getComputedStyle(el).marginTop,
        };
    el.style.overflow = 'hidden';
    el.style.transition = 'none';
    el.style.height = `${start.height}px`;
    el.style.marginTop = start.margin;
    void el.offsetHeight;
    el.style.transition = '';
    el.classList.add('rev-room');
    el.style.height = `${height}px`;
    el.style.marginTop = margin;
    after(el, ROOM, () => {
      el.style.cssText = '';
      el.classList.remove('rev-room');
      if (!on) el.classList.remove('rev-on');
    });
    return ROOM;
  };

  /** Pieces written in crimson and not yet dry, with their beats. */
  /** @type {Map<HTMLElement, number>} */
  const wet = new Map();
  /** Dries what's wet, or only what a beat other than `beat` wrote. */
  const dry = (beat = Number.NaN) => {
    for (const [el, from] of wet) {
      if (from === beat) continue;
      el.classList.remove('rev-fresh');
      wet.delete(el);
    }
  };

  /**
   * A move: `run` plays it forward or back, at once or in its own time, and
   * says how long that takes; `cost` is how long at its own pace.
   * @typedef {{run: (forward: boolean, now: boolean) => number, cost: number}} Move
   */
  /**
   * A change, or the erasing of what the beat before struck through: its
   * moves, and what to keep in view. `fresh` comes up as it plays forward,
   * `gone` as it plays back.
   * @typedef {{beat: number, view: HTMLElement[], fresh: Rev[], gone: Rev[], moves: Move[]}} Step
   */

  /** A word written (`on`) or erased, as the step goes forward. */
  const word = (
    /** @type {HTMLElement} */ w,
    /** @type {boolean} */ on,
    /** @type {boolean} */ inline,
    /** @type {number} */ pace,
  ) =>
    /** @type {Move} */ ({
      run: (forward, now) => {
        put(w, on === forward, inline, now);
        return pace;
      },
      cost: pace,
    });
  /** How long a piece takes to open up, or close. */
  const roomFor = (/** @type {Rev} */ rev) =>
    rev.block && !inks(rev.el) ? ROOM : 0;
  /** A piece written: it opens, then its words come up one by one. */
  const write = (/** @type {Rev} */ rev, /** @type {number} */ pace) => {
    /** @type {Move[]} */
    const moves = [
      {
        run: (forward, now) => {
          if (forward && !now) {
            rev.el.classList.add('rev-fresh');
            wet.set(rev.el, rev.from?.beat ?? 0);
          }
          return open(rev, forward, now);
        },
        cost: roomFor(rev),
      },
    ];
    if (inks(rev.el)) {
      moves.push({ run: sign, cost: INK });
    } else {
      for (const w of wordsOf(rev)) moves.push(word(w, true, !rev.block, pace));
    }
    return moves;
  };
  /** A piece erased, last word first, then closed up. */
  const erase = (/** @type {Rev} */ rev, /** @type {number} */ pace) => [
    ...wordsOf(rev)
      .reverse()
      .map((w) => word(w, false, !rev.block, pace)),
    /** @type {Move} */ ({
      run: (forward, now) => open(rev, !forward, now),
      cost: roomFor(rev),
    }),
  ];
  /** A line struck through what a change replaces, or lifted off it. */
  const strike = (/** @type {Rev[]} */ cut) =>
    /** @type {Move} */ ({
      cost: STRIKE,
      run: (forward, now) => {
        for (const { el } of cut) {
          cancel(el);
          el.classList.remove('rev-striking', 'rev-lifting');
          if (now) {
            el.classList.toggle('rev-struck', forward);
            continue;
          }
          el.classList.add(
            'rev-struck',
            forward ? 'rev-striking' : 'rev-lifting',
          );
          after(el, STRIKE, () => {
            el.classList.remove('rev-striking', 'rev-lifting');
            if (!forward) el.classList.remove('rev-struck');
          });
        }
        return STRIKE;
      },
    });
  /** The sign-off inks itself in, or fades back out. */
  const sign = (/** @type {boolean} */ forward, /** @type {boolean} */ now) => {
    if (!(closing instanceof HTMLElement)) return 0;
    for (const line of signOff) line.classList.remove('is-inking');
    closing.classList.remove('rev-signing');
    closing.classList.toggle('rev-blank', !forward);
    if (now || !forward) return now ? 0 : WORD;
    void closing.offsetWidth;
    closing.classList.add('rev-signing');
    for (const line of signOff) line.classList.add('is-inking');
    return INK;
  };

  // The tape: every beat's changes as steps of moves, in order. Before a
  // beat's own changes, what the beat before it struck through is erased.
  const first = Math.min(...revs.map((rev) => rev.from?.beat ?? Infinity), -1);
  const last = Math.max(...revs.map((rev) => rev.from?.beat ?? -1), -1);
  /** @type {Step[]} */
  const steps = [];
  /** Moves done by the end of each beat. @type {Map<number, number>} */
  const ends = new Map();
  /** @type {Array<{move: Move, step: Step}>} */
  const tape = [];
  for (let beat = first; beat <= last; beat++) {
    const pace = beat < -1 ? BRISK : PACE;
    const struck = revs.filter(
      (rev) => rev.until?.beat === beat - 1 && !rev.quiet,
    );
    if (struck.length) {
      steps.push({
        beat,
        view: struck.map((rev) => rev.el),
        fresh: [],
        gone: struck,
        moves: [...struck].reverse().flatMap((rev) => erase(rev, pace)),
      });
    }
    const numbers = new Set(
      revs.flatMap((rev) =>
        [rev.from, rev.until]
          .filter((m) => m?.beat === beat)
          .map((m) => /** @type {Moment} */ (m).step),
      ),
    );
    for (const n of [...numbers].sort((a, b) => a - b)) {
      const fresh = revs.filter(
        (rev) => rev.from?.beat === beat && rev.from.step === n,
      );
      const cut = revs.filter(
        (rev) => rev.until?.beat === beat && rev.until.step === n,
      );
      const loud = cut.filter((rev) => !rev.quiet);
      /** @type {Move[]} */
      const moves = [
        // A lone full stop just goes; it isn't struck through.
        ...cut.filter((rev) => rev.quiet).flatMap((rev) => erase(rev, pace)),
        ...(loud.length ? [strike(loud)] : []),
        ...fresh.flatMap((rev) => write(rev, pace)),
        { run: () => BREATH, cost: BREATH },
      ];
      steps.push({
        beat,
        view: [...fresh, ...cut].map((rev) => rev.el),
        fresh,
        gone: [],
        moves,
      });
    }
    for (const step of steps.filter((s) => s.beat === beat)) {
      for (const move of step.moves) tape.push({ move, step });
    }
    ends.set(beat, tape.length);
  }
  /** Moves done once the letter reads as it did at `beat`. */
  const end = (/** @type {number} */ beat) =>
    beat < first ? 0 : (ends.get(Math.min(beat, last)) ?? 0);

  /**
   * Shows the letter as it read at `beat`, at once: every piece as it stood,
   * nothing on its way.
   */
  const show = (/** @type {number} */ beat) => {
    for (const { el, from, until, quiet } of revs) {
      const start = from?.beat ?? -Infinity;
      const stop = until?.beat ?? Infinity;
      const on = start <= beat && (beat < stop || (beat === stop && !quiet));
      cancel(el);
      el.style.cssText = '';
      el.classList.toggle('rev-on', on);
      el.classList.toggle('rev-struck', on && !!until && beat === stop);
      el.classList.remove(
        'rev-fresh',
        'rev-striking',
        'rev-lifting',
        'rev-room',
        'rev-blank',
        'rev-signing',
      );
    }
    for (const w of /** @type {NodeListOf<HTMLElement>} */ (
      sheet.querySelectorAll('.rev-w')
    )) {
      cancel(w);
      w.classList.remove('is-blank', 'is-out');
    }
    for (const line of signOff) line.classList.remove('is-inking');
    wet.clear();
  };

  // Before the opening, nothing is written yet; without it the letter
  // starts as it was before the first beat.
  let at = root.classList.contains('reel-intro') ? first - 1 : -1;
  let head = end(at); // moves done
  /** @type {Step | null} */
  let inStep = null; // the step the last move was in
  let timer = 0;
  let done = false; // folded: the usual letter
  let hurrying = false;
  let resting = false; // caught up, waiting to dry or slide home

  const writing = (/** @type {boolean} */ on) => {
    if (root.classList.contains('reel-writing') === on) return;
    root.classList.toggle('reel-writing', on);
    if (!on) dispatchEvent(new Event('reel:written'));
  };
  const wait = (/** @type {number} */ ms, /** @type {() => void} */ then) => {
    clearTimeout(timer);
    timer = window.setTimeout(then, ms);
  };
  /** The letter catches up with the reel at once. */
  const snap = () => {
    clearTimeout(timer);
    timer = 0;
    resting = false;
    head = end(at);
    inStep = null;
    show(at);
  };

  /**
   * The beat the reel is on plays at its own pace. What's left of beats it
   * has already moved past (on, or back) plays faster, all of it within
   * LEFT ms, so the letter is never far behind the reader.
   */
  let rush = 1;
  /** @param {Step} step @param {boolean} forward */
  const past = (step, forward) =>
    forward ? step.beat < at : step.beat > at + 1;
  const behind = () => {
    const goal = end(at);
    const forward = goal > head;
    let work = 0;
    for (let i = Math.min(head, goal); i < Math.max(head, goal); i++) {
      if (past(tape[i].step, forward)) work += tape[i].move.cost;
    }
    rush = Math.max(1, work / LEFT);
  };
  /** @param {Step} step @param {boolean} forward */
  const speed = (step, forward) => (past(step, forward) ? rush : 1);

  /** One move toward the beat the reel is on, then the next. */
  const tick = () => {
    timer = 0;
    const goal = end(at);
    if (head === goal) return rest();
    resting = false;
    writing(true);
    const forward = goal > head;
    const { move, step } = tape[forward ? head : head - 1];
    if (step !== inStep) {
      inStep = step;
      // The beat before's ink dries as the next one starts.
      if (forward) dry(step.beat);
      // Into view first, where the change will stand once it's made. The
      // opening's frame is written where it stands.
      const y = step.beat < -1 ? 0 : preview(step, forward);
      if (y !== shift) {
        slide(y);
        return wait((GLIDE * 0.8) / speed(step, forward), tick);
      }
    }
    const ms = move.run(forward, false);
    head += forward ? 1 : -1;
    wait(ms / speed(step, forward), tick);
  };
  /**
   * Where to slide the sheet for a step about to play: aimed with what will
   * come up taking the room it will, put back before anything is drawn.
   * @param {Step} step @param {boolean} forward
   */
  const preview = (step, forward) => {
    sheet.classList.add('rev-still');
    /** @type {Array<() => void>} */
    const undo = [];
    for (const rev of forward ? step.fresh : step.gone) {
      const { el } = rev;
      if (!el.classList.contains('rev-on')) {
        el.classList.add('rev-on');
        undo.push(() => el.classList.remove('rev-on'));
      }
      for (const w of wordsOf(rev)) {
        const was = w.className;
        w.className = 'rev-w';
        undo.push(() => {
          w.className = was;
        });
      }
    }
    const y = aim(step.view);
    for (const back of undo.reverse()) back();
    void sheet.offsetWidth;
    sheet.classList.remove('rev-still');
    return y;
  };
  /**
   * Caught up. Written forward, the beat's words stay wet a moment, then
   * dry; the last beat, signed, stands a little longer and slides home.
   */
  const rest = () => {
    if (resting) return;
    resting = true;
    if (!wet.size) return writing(false);
    const signed = at >= last;
    wait(signed ? SIGNED : HOLD, () => {
      dry();
      if (!signed || !shift) return writing(false);
      slide(0);
      wait(GLIDE, () => writing(false));
    });
  };

  addEventListener('reel:beat', (event) => {
    const beat = /** @type {CustomEvent<number>} */ (event).detail;
    if (done || beat === at) return;
    at = beat;
    behind();
    if (reduced.matches || root.classList.contains('reel-rushing')) {
      snap();
      const changed = revs.filter(
        (rev) => rev.from?.beat === beat || rev.until?.beat === beat,
      );
      slide(beat < -1 ? 0 : aim(changed.map((rev) => rev.el)));
      writing(false);
      return;
    }
    // Mid-move, the next move steers; at rest, start now.
    if (!timer || resting) {
      resting = false;
      tick();
    }
  });

  // Hurry: the words finish at once and the sheet slides home, then the
  // reel can fold.
  addEventListener('reel:hurry', () => {
    if (done || hurrying || !root.classList.contains('reel-writing')) return;
    snap();
    hurrying = true;
    const glide = shift && !reduced.matches ? GLIDE : 0;
    slide(0);
    const home = () => {
      hurrying = false;
      writing(false);
    };
    if (glide) wait(glide, home);
    else home();
  });

  addEventListener('reel:fold', () => {
    if (done) return;
    snap();
    done = true;
    slide(0, false);
    // However far it got, the page is today's letter from here on, word
    // for word the markup the usual page has.
    show(Infinity);
    for (const w of sheet.querySelectorAll('.rev-w')) {
      const parent = w.parentNode;
      w.replaceWith(...w.childNodes);
      parent?.normalize();
    }
    root.classList.remove('reel-writing');
  });
  show(at);
})();
