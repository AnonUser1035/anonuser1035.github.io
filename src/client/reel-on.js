// @ts-check
/*
 * Turns the reel on (see reel.js). Inlined in the head, so it runs before
 * the page first renders and the letter never shows under the strip for a
 * moment before the reel takes it.
 *
 * Coming back with the Back button skips the reel: the reader gets the usual
 * page where they left it, not the introduction again. A reload or a new
 * visit starts the reel from the top.
 */
(() => {
  const entry = /** @type {PerformanceNavigationTiming | undefined} */ (
    performance.getEntriesByType?.('navigation')[0]
  );
  const back = entry?.type === 'back_forward';
  history.scrollRestoration = back ? 'auto' : 'manual';
  if (!back) document.documentElement.classList.add('reel-on');
})();
