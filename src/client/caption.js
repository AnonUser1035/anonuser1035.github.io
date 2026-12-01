// @ts-check
/*
 * The caption under the strip is written the way the letter is (drafts.js):
 * a new caption comes up a word at a time, and the one before it is erased
 * first, the reverse way, last word first. Turning back partway turns
 * around from wherever it got to.
 *
 * reel.js and strip.js ask for a caption with caption:show on the caption
 * box: `from` is the element to copy (a beat's sizer, the hint, or the
 * reel's cue), or null for none. `pace` is 'write' for the reel and the
 * hand-off after it; 'brisk' for the reader's own hovers and clicks, which
 * don't wait for an eraser: the old caption goes and the new one comes up
 * quickly, so pointing at a beat answers at once; and 'now' shows it
 * whole. The caption's text is the new one straight away,
 * for screen readers and the other scripts; what's erased is a copy of the
 * old one, hidden from screen readers. Under reduced motion it changes at
 * once. Inlined into the page.
 */
(() => {
  const box = document.querySelector('.caption-box');
  const current = document.querySelector('.caption-current');
  if (!(box instanceof HTMLElement) || !(current instanceof HTMLElement)) {
    return;
  }
  /** ms between words: as they're written, and as they're erased. */
  const PACES = {
    write: { write: 34, erase: 16 },
    brisk: { write: 10, erase: 0 },
  };
  const FADE = 160; // ms a word takes to go (strip.css)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ghost = document.createElement('p');
  ghost.className = 'caption caption-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  current.after(ghost);

  /**
   * Wraps the caption's words in spans, spaces included so a link's
   * underline never shows ahead of its words. Returns the words that show
   * (not the touch-screen half of the cue on a desktop, say).
   */
  const split = (/** @type {HTMLElement} */ el) => {
    /** @type {HTMLElement[]} */
    const words = [];
    const walk = (/** @type {Node} */ node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE) {
          const parts = (child.textContent ?? '').match(/\s*\S+\s*|\s+/g);
          child.replaceWith(
            ...(parts ?? []).map((part) => {
              const word = document.createElement('span');
              word.className = 'cw is-blank';
              word.textContent = part;
              words.push(word);
              return word;
            }),
          );
        } else walk(child);
      }
    };
    walk(el);
    return words.filter((word) => word.checkVisibility?.() ?? true);
  };

  /** What the caption shows, or is on its way to: a source element. */
  /** @type {Element | null} */
  let source = null;
  /** @type {HTMLElement[]} */
  let words = [];
  let typed = 0; // of `words`, written so far
  /** The caption being erased, and how many of its words still show. */
  /** @type {Element | null} */
  let gone = null;
  /** @type {HTMLElement[]} */
  let ghostWords = [];
  let left = 0;
  let pace = PACES.write;
  let timer = 0;

  /** In ink, not the caption's grey: the reel's cue. */
  const tone = (/** @type {HTMLElement} */ el, /** @type {boolean} */ ink) =>
    el.classList.toggle('caption--ink', ink);

  const clearGhost = () => {
    ghost.replaceChildren();
    gone = null;
    ghostWords = [];
    left = 0;
  };
  /** Everything at once: the ghost gone, every word written. */
  const settle = () => {
    clearTimeout(timer);
    timer = 0;
    clearGhost();
    for (const word of words) word.classList.remove('is-blank');
    typed = words.length;
  };

  const tick = () => {
    timer = 0;
    if (left > 0) {
      ghostWords[--left].classList.add('is-blank');
      // The last word's fade plays out before the new caption starts.
      timer = window.setTimeout(tick, left ? pace.erase : FADE);
      return;
    }
    if (gone || ghost.firstChild) clearGhost();
    if (typed < words.length) {
      words[typed++].classList.remove('is-blank');
      timer = window.setTimeout(tick, pace.write);
    }
  };

  /**
   * @param {Element | null} from What to show, or null for nothing.
   * @param {'write' | 'brisk' | 'now'} speed
   */
  const show = (from, speed) => {
    if (from === source && speed !== 'now') return;
    if (from && from === gone && from !== source) {
      // Back to the caption being erased: it's written back from where the
      // eraser got to, and the one that hadn't started yet never shows.
      current.replaceChildren(...ghost.childNodes);
      tone(current, ghost.classList.contains('caption--ink'));
      words = ghostWords;
      typed = left;
      ghostWords = [];
      left = 0;
      gone = null;
    } else if (from !== source) {
      if (speed !== 'write') clearGhost();
      else if (typed > 0) {
        // What shows now is erased, from the last word written back.
        ghost.replaceChildren(...current.childNodes);
        tone(ghost, current.classList.contains('caption--ink'));
        gone = source;
        ghostWords = words;
        left = typed;
      }
      // (Nothing written yet: it's simply replaced, and the eraser goes on.)
      current.innerHTML = from ? from.innerHTML : '';
      tone(current, !!from?.classList.contains('caption-cue'));
      words = split(current);
      typed = 0;
    }
    source = from;
    if (speed === 'now' || reduced.matches) return settle();
    pace = PACES[speed];
    if (!timer) tick();
  };

  box.addEventListener('caption:show', (event) => {
    const { from = null, pace: speed = 'write' } =
      /** @type {CustomEvent<{from?: Element | null, pace?: 'write' | 'brisk' | 'now'}>} */ (
        event
      ).detail ?? {};
    show(from, speed);
  });
})();
