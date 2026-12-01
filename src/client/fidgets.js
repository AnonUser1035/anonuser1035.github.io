// @ts-check
/*
 * Easter egg. Nothing announces it: a soft halo on hover is the only hint.
 * It's pointer-only, so it adds no tab stop and screen readers skip it.
 *
 * - Tear-off: click the blank paper at the strip's right end, from just
 *   before the pen dot; the printout tears away, with every note written
 *   on it (marks.js), and fresh paper prints.
 */
(() => {
  const strip = document.querySelector('.strip');
  const svg = strip?.querySelector('.strip-svg');
  if (!(strip instanceof HTMLElement) || !(svg instanceof SVGSVGElement)) {
    return;
  }

  const pen = /** @type {SVGCircleElement} */ (svg.querySelector('.strip-pen'));
  // The paper's size in mm (the reel's opening films it through the
  // viewBox, so that can't be trusted while it plays).
  const width = Number(strip.dataset.width);
  const penX = Number(pen.getAttribute('cx'));
  /** mm of the trace before the pen dot that the tear target covers. */
  const PEN_REACH = 1;

  /** @param {number} mm */
  const pct = (mm) => `${(mm / width) * 100}%`;
  /** @param {number} index Beat to hold, or -1 to let go. */
  const hold = (index) =>
    strip.dispatchEvent(new CustomEvent('strip:hold', { detail: index }));

  // Tear-off. A copy of the printout, cut along a ragged line just past the
  // pen, tears from the bottom up in a few catches (still held at the top),
  // then lifts free and away. A thin band of paper fibers shows along the
  // torn edge. Fresh paper waits underneath, its labels held back, and
  // starts printing once the old sheet is clear.
  let tearing = false;
  /**
   * A torn edge from top to bottom around x: a wandering line with small
   * jags and the odd deeper notch, plus how far fibers stick out past it.
   * @param {number} x @param {number} h px
   */
  const tearLine = (x, h) => {
    /** @type {Array<[x: number, y: number, fiber: number]>} */
    const points = [];
    let drift = 0;
    for (let y = 0; y < h; y += 1.5 + Math.random() * 3) {
      drift = Math.max(-6, Math.min(6, drift + (Math.random() - 0.5) * 2.4));
      const notch = Math.random() < 0.08 ? (Math.random() - 0.5) * 7 : 0;
      const jag = (Math.random() - 0.5) * 3 + notch;
      points.push([x + drift + jag, y, 1 + Math.random() * 2.5]);
    }
    points.push([x + drift, h, 1.5]);
    return points;
  };
  /**
   * @param {Array<[number, number, number]>} line
   * @param {boolean} fibers include the fibers past the edge
   */
  const sheetShape = (line, fibers) => {
    const h = line[line.length - 1][1];
    const edge = line.map(
      ([x, y, fiber]) =>
        `${(x + (fibers ? fiber : 0)).toFixed(1)}px ${y.toFixed(1)}px`,
    );
    return `polygon(0 0,${edge.join(',')},0 ${h}px)`;
  };
  const tearOff = () => {
    if (tearing) return;
    const prints = strip
      .getAnimations({ subtree: true })
      .filter((animation) => animation instanceof CSSAnimation);
    if (prints.length === 0) return; // reduced motion: nothing prints

    hold(-1);
    tearing = true;
    const box = strip.getBoundingClientRect();
    const tearX = ((penX + 2.5) / width) * box.width;
    const line = tearLine(tearX, box.height);
    const torn = document.createElement('div');
    torn.className = 'strip-torn';
    torn.inert = true;
    torn.setAttribute('aria-hidden', 'true');
    torn.style.transformOrigin = `${tearX}px 0`;
    const fibers = document.createElement('div');
    fibers.className = 'strip-torn-fibers';
    fibers.style.clipPath = sheetShape(line, true);
    const paper = document.createElement('div');
    paper.className = 'strip-torn-paper';
    paper.style.clipPath = sheetShape(line, false);
    const sheet = /** @type {SVGSVGElement} */ (svg.cloneNode(true));
    for (const el of sheet.querySelectorAll(
      'defs, .strip-pen, .strip-marks, .strip-lift',
    )) {
      el.remove();
    }
    // The pen's notes go with the old paper.
    svg.querySelector('.strip-notes')?.remove();
    sheet.querySelector('.strip-trace')?.removeAttribute('clip-path');
    const labels = strip.querySelectorAll('.strip-print--lead, .strip-tick');
    paper.append(sheet, ...[...labels].map((el) => el.cloneNode(true)));
    torn.append(fibers, paper);
    strip.append(torn);
    strip.classList.add('strip--fresh');

    for (const animation of prints) {
      animation.currentTime = 0;
      animation.pause();
    }

    const flat = 'drop-shadow(0 0 0 rgb(0 0 0 / 0))';
    const lifted = 'drop-shadow(0 2px 4px rgb(0 0 0 / 0.16))';
    const away = 'drop-shadow(0 10px 14px rgb(0 0 0 / 0.1))';
    const slip = 'cubic-bezier(0.6, 0, 0.9, 0.6)';
    /**
     * @param {number} offset
     * @param {string} transform
     * @param {string} filter
     * @param {number} opacity
     * @param {string} [easing]
     */
    const frame = (offset, transform, filter, opacity, easing = 'linear') => ({
      offset,
      transform,
      filter,
      opacity,
      easing,
    });
    torn.animate(
      [
        frame(0, 'rotate(0deg)', flat, 1),
        // The tear runs up from the bottom edge in catches.
        frame(0.1, 'rotate(0.3deg)', lifted, 1, slip),
        frame(0.16, 'rotate(0.36deg)', lifted, 1),
        frame(0.26, 'rotate(0.85deg)', lifted, 1, slip),
        frame(0.31, 'rotate(0.9deg)', lifted, 1),
        frame(
          0.42,
          'rotate(1.5deg)',
          lifted,
          1,
          'cubic-bezier(0.4, 0, 0.7, 0.6)',
        ),
        // Free: lifted toward the reader and away.
        frame(
          0.6,
          'translate(-1%, -8%) rotate(1.9deg) scale(1.015)',
          away,
          0.85,
        ),
        frame(1, 'translate(-2.5%, -20%) rotate(2.4deg) scale(1.04)', away, 0),
      ],
      { duration: 1000 },
    ).onfinish = () => {
      torn.remove();
      strip.classList.remove('strip--fresh');
      for (const animation of prints) animation.play();
      tearing = false;
    };
  };
  // The target: the paper the pen hasn't reached, from a millimeter
  // before the pen dot to the strip's right edge, top to bottom.
  const penHit = document.createElement('span');
  penHit.className = 'strip-pen-hit';
  penHit.setAttribute('aria-hidden', 'true');
  penHit.style.left = pct(penX - PEN_REACH);
  penHit.style.animationDelay = pen.style.animationDelay;
  penHit.addEventListener('click', tearOff);
  strip.append(penHit);
})();
