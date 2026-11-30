// @ts-check
/*
 * Turns the reel on (see reel.js). Inlined in the head, so it runs before
 * the page first renders and the letter never shows under the strip for a
 * moment before the reel takes it.
 *
 * Coming back with the Back button skips the reel: the reader gets the usual
 * page where they left it, not the introduction again. A reload or a new
 * visit starts the reel from the top, with its opening (reel-intro) unless
 * the address names a moment or the reader prefers reduced motion; it's
 * turned on here too so the first paint already shows the paper blown up.
 */
(() => {
  const entry = /** @type {PerformanceNavigationTiming | undefined} */ (
    performance.getEntriesByType?.('navigation')[0]
  );
  const back = entry?.type === 'back_forward';
  history.scrollRestoration = back ? 'auto' : 'manual';
  if (back) return;
  const root = document.documentElement;
  root.classList.add('reel-on');
  // The opening plays on a plain visit: not for a link to a moment, and
  // not under reduced motion.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!location.hash && !still) root.classList.add('reel-intro');
})();
