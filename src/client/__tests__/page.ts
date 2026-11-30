/**
 * Test helper: loads the built homepage into jsdom and runs the inline script
 * it ships, with stand-ins for the browser APIs jsdom lacks.
 */
import { renderSite } from '../../render/site.ts';

export interface FakeAnimation {
  target: Element;
  keyframes: Keyframe[];
  onfinish: (() => void) | null;
  finish(): void;
}

/** Stands in for the strip's CSS print animations. */
export class FakeCSSAnimation {
  currentTime: number | null = 3400;
  playing = true;
  pause() {
    this.playing = false;
  }
  play() {
    this.playing = true;
  }
}

const html = renderSite()['index.html'];

/** Takes away the listeners the last page's script added to the window. */
let unload: Array<() => void> = [];

/** Runs the script, noting the listeners it adds to document and window. */
function run(script: string) {
  for (const off of unload) off();
  unload = [];
  const targets: EventTarget[] = [document, window];
  const adds = targets.map((target) => target.addEventListener);
  // A bare addEventListener(...) call is the window's, with no `this`.
  targets.forEach((target, i) => {
    target.addEventListener = (
      ...args: Parameters<EventTarget['addEventListener']>
    ) => {
      unload.push(() => target.removeEventListener(args[0], args[1], args[2]));
      return adds[i].apply(target, args);
    };
  });
  try {
    new Function(script)();
  } finally {
    targets.forEach((target, i) => {
      target.addEventListener = adds[i];
    });
  }
}

/**
 * @param hash The address's fragment when the page opens, e.g. '#rugby'.
 * @param reel Open the page as a new visit does, on the reel
 *   (src/client/reel.js). By default the page opens the way the Back button
 *   returns to it: the usual page, with the strip in strip.js's hands.
 * @param intro With `reel`, play the reel's opening too, as a plain visit
 *   does. Off by default, so the reel starts where the opening lands.
 * @param before Runs after the page is in the DOM and before its script, to
 *   stub layout jsdom doesn't do.
 */
export function loadHome({
  reducedMotion = false,
  hash = '',
  reel = false,
  intro = false,
  before,
}: {
  reducedMotion?: boolean;
  hash?: string;
  reel?: boolean;
  intro?: boolean;
  before?: () => void;
} = {}) {
  const animations: FakeAnimation[] = [];
  const prints = [new FakeCSSAnimation(), new FakeCSSAnimation()];

  Object.assign(globalThis, { CSSAnimation: FakeCSSAnimation });
  window.matchMedia = ((query: string) => ({
    matches: reducedMotion && query.includes('reduce'),
    media: query,
  })) as unknown as typeof window.matchMedia;
  Element.prototype.animate = function (this: Element, keyframes) {
    const animation: FakeAnimation = {
      target: this,
      keyframes: keyframes as Keyframe[],
      onfinish: null,
      finish() {
        this.onfinish?.();
      },
    };
    animations.push(animation);
    return animation as unknown as Animation;
  };
  // Under reduced motion the strip's CSS animations are off: nothing prints.
  Element.prototype.getAnimations = () =>
    (reducedMotion ? [] : prints) as unknown as Animation[];
  Element.prototype.setPointerCapture = () => {};

  history.replaceState(null, '', `/${hash}`);
  // How the reader got here decides whether the reel runs (reel-on.js).
  performance.getEntriesByType = () =>
    [
      { type: reel ? 'navigate' : 'back_forward' },
    ] as unknown as PerformanceEntryList;
  document.documentElement.className = '';
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.body.innerHTML = page.body.innerHTML;
  before?.();
  const scripts = (part: HTMLElement) =>
    [...part.querySelectorAll('script:not([type])')]
      .map((s) => s.textContent)
      .join('\n');
  // The head's script decides on the reel and its opening, before the page.
  run(scripts(page.head));
  if (!intro) document.documentElement.classList.remove('reel-intro');
  run(scripts(page.body));

  return { animations, prints };
}
