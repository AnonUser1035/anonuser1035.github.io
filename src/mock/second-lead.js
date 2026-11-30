// @ts-check
/*
 * Dev-only: drives the second-lead mocks (see second-lead.ts) on top of the
 * real strip, strip.js and the easter eggs. Changing the lead reprints: the
 * old printout tears off through the egg's own tear, and the fresh paper
 * prints the new lead. Under reduced motion it switches in place.
 */
(() => {
  const data = document.getElementById('mock-config')?.textContent;
  const strip = document.querySelector('.strip');
  if (!data || !(strip instanceof HTMLElement)) return;
  /**
   * @typedef {{ d: string, penY: number, markerY: number, baseline: number }} View
   * @type {{
   *   variant: 'a' | 'b' | 'c',
   *   one: View,
   *   two: View & { height: number, grid: { minor: string, major: string } },
   *   captions: string[],
   *   plainCaptions: string[],
   *   second: string[],
   * }}
   */
  const config = JSON.parse(data);
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (/** @type {string} */ selector) =>
    /** @type {HTMLElement} */ (strip.querySelector(selector));
  const svg = $('.strip-svg');
  const trace = $('.strip-trace');
  const pen = $('.strip-pen');
  const ink = $('.strip-ink');
  const lead = $('.strip-print--lead');
  const penHit = $('.strip-pen-hit');
  const box = /** @type {HTMLElement} */ (
    document.querySelector('.caption-box')
  );
  const beats = [...strip.querySelectorAll('.strip-beat')];
  const sizers = [...document.querySelectorAll('.caption-sizer')].slice(1);
  const HEIGHT = 30;

  /** Lead II as built, to come back to. @type {View} */
  const II = {
    d: trace.getAttribute('d') ?? '',
    penY: Number(pen.getAttribute('cy')),
    markerY: Number(strip.dataset.markerY),
    baseline: Number(strip.dataset.baseline),
  };
  const captionsII = sizers.map((s) => s.innerHTML);
  const labelsII = beats.map((b) => b.getAttribute('aria-label') ?? '');

  /** Draws one view on the paper, with the dot, pen and gain to match. */
  const draw = (/** @type {View} */ view, /** @type {number} */ height) => {
    trace.setAttribute('d', view.d);
    pen.setAttribute('cy', String(view.penY));
    penHit.style.top = `${(view.penY / height) * 100}%`;
    strip.dataset.markerY = String(view.markerY);
    ink.style.transformOrigin = `0 ${view.baseline}px`;
    strip.style.setProperty(
      '--marks-rise',
      `${view.baseline - view.markerY}px`,
    );
    strip.style.setProperty('--pen-rise', `${view.baseline - view.penY}px`);
  };
  const caption = (
    /** @type {string[]} */ html,
    /** @type {string[]} */ labels,
  ) => {
    sizers.forEach((s, i) => {
      s.innerHTML = html[i];
    });
    beats.forEach((b, i) => {
      b.setAttribute('aria-label', labels[i]);
    });
  };
  /**
   * Tears off the printout (the egg ignores the click mid-tear, and can't
   * tear under reduced motion), then changes the fresh paper.
   * @param {(torn: HTMLElement | null) => void} change
   */
  const reprint = (change) => {
    penHit.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const torn = /** @type {HTMLElement | null} */ ($('.strip-torn'));
    if (torn || reduced.matches) change(torn);
  };

  // A: the lead label is a switch between II and aVR.
  if (config.variant === 'a') {
    let avr = false;
    lead.addEventListener('click', () =>
      reprint(() => {
        avr = !avr;
        draw(avr ? config.one : II, HEIGHT);
        lead.textContent = avr ? 'aVR' : 'II';
        caption(
          avr ? config.captions : captionsII,
          avr ? config.plainCaptions : labelsII,
        );
      }),
    );
  }

  // B: the lead label adds a second channel, aVR, under lead II.
  if (config.variant === 'b') {
    const two = config.two;
    const [minor, major] = [...strip.querySelectorAll('.strip-grid')];
    const gridII = [minor.getAttribute('d'), major.getAttribute('d')];
    const reveal = $('#strip-reveal rect');
    svg.setAttribute('preserveAspectRatio', 'xMinYMin slice');
    const channel = document.createElementNS(NS, 'g');
    const trace2 = /** @type {Element} */ (trace.cloneNode());
    trace2.setAttribute('d', two.d);
    trace2.setAttribute('class', 'strip-trace mock-trace');
    const pen2 = /** @type {SVGElement} */ (pen.cloneNode());
    pen2.setAttribute('cy', String(two.penY));
    channel.append(trace2, pen2);
    const label2 = /** @type {HTMLElement} */ (lead.cloneNode());
    label2.className = 'strip-print mock-lead2';
    label2.textContent = 'aVR';
    label2.style.top = `${((two.baseline - 14) / two.height) * 100}%`;
    let both = false;

    /** The paper grows (or shrinks) to its new height under the torn sheet. */
    const grow = (/** @type {number} */ height) => {
      const from = strip.offsetHeight;
      strip.style.aspectRatio = `250 / ${height}`;
      const to = strip.offsetHeight;
      if (reduced.matches) return;
      strip.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: 700,
        easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
      });
    };
    lead.addEventListener('click', () =>
      reprint((torn) => {
        both = !both;
        const height = both ? two.height : HEIGHT;
        if (torn) {
          torn.style.height = `${strip.offsetHeight}px`;
          torn.style.bottom = 'auto';
        }
        grow(height);
        svg.setAttribute('viewBox', `0 0 250 ${height}`);
        minor.setAttribute('d', both ? two.grid.minor : (gridII[0] ?? ''));
        major.setAttribute('d', both ? two.grid.major : (gridII[1] ?? ''));
        reveal.setAttribute('height', String(height));
        penHit.style.top = `${(II.penY / height) * 100}%`;
        if (both) {
          // The second pen comes down when the fresh paper starts printing.
          pen2.style.animationDelay = reduced.matches
            ? '0s'
            : `${parseFloat(pen.style.animationDelay) + 1}s`;
          $('.strip-marks').before(channel);
          strip.append(label2);
        } else {
          channel.remove();
          label2.remove();
        }
        caption(
          both ? captionsII.map((c, i) => c + config.second[i]) : captionsII,
          both
            ? labelsII.map((l, i) => `${l} aVR: ${config.plainCaptions[i]}`)
            : labelsII,
        );
      }),
    );
  }

  // C: nothing on the strip changes; a held beat's caption gains its aVR
  // line once the pen has retraced it.
  if (config.variant === 'c') {
    caption(
      captionsII.map((c, i) => c + config.second[i]),
      labelsII,
    );
    const sync = () => {
      const shown = beats.find(
        (b) => b.getAttribute('aria-selected') === 'true',
      );
      box.classList.toggle(
        'mock-held',
        !!shown?.classList.contains('strip-beat--held'),
      );
    };
    new MutationObserver(sync).observe(strip, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'class'],
    });
  }
})();
