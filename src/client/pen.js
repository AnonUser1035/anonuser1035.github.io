// @ts-check
/*
 * The pen at work: while the trace prints, the crimson dot rides its leading
 * edge, so the strip is seen being written. Then it rests at the end of the
 * trace and blinks (strip.css). On phones the paper runs under it (strip.js),
 * so it holds still but for the waves. Under reduced motion nothing prints.
 */
(() => {
  const strip = document.querySelector('.strip');
  const dot = strip?.querySelector('.strip-pen-dot');
  const reveal = strip?.querySelector('.strip-reveal');
  const effect = reveal?.getAnimations?.()[0]?.effect;
  if (
    !(strip instanceof HTMLElement) ||
    !(dot instanceof HTMLElement) ||
    !reveal ||
    !effect
  ) {
    return;
  }
  const printed = Number(reveal.getAttribute('width'));
  // The trace's points, mm: a start, then steps ("M0 20.3l.05-.14 ...").
  const d = strip.querySelector('.strip-trace')?.getAttribute('d') ?? '';
  const [x0, y0, ...steps] = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  /** @type {Array<[x: number, y: number]>} */
  const points = [[x0, y0]];
  for (let i = 0; i < steps.length; i += 2) {
    const [x, y] = points[points.length - 1];
    points.push([x + steps[i], y + steps[i + 1]]);
  }
  // Where the dot rests, at the trace's end.
  const [endX, endY] = points[points.length - 1];

  let k = 0;
  const ride = () => {
    const progress = effect.getComputedTiming().progress ?? 1;
    const riding = progress < 1;
    dot.classList.toggle('strip-pen-dot--riding', riding);
    if (!riding) {
      dot.style.translate = '';
      return;
    }
    const x = Math.min(progress * printed, endX);
    while (k < points.length - 2 && points[k + 1][0] < x) k += 1;
    const [ax, ay] = points[k];
    const [bx, by] = points[k + 1];
    const y = ay + ((x - ax) / (bx - ax || 1)) * (by - ay);
    const px = strip.clientWidth / Number(strip.dataset.width);
    dot.style.translate = `${(x - endX) * px}px ${(y - endY) * px}px`;
    requestAnimationFrame(ride);
  };
  const start = () => {
    k = 0;
    ride();
  };
  start();
  strip.addEventListener('strip:print', start);
})();
