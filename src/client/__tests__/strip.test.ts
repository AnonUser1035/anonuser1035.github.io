import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HINT, MILESTONES } from '../../data/content.ts';
import { buildStrip, STRIP_WIDTH_MM } from '../../lib/ecg.ts';
import { plain } from '../../render/html.ts';
import { loadHome } from './page.ts';

const geometry = buildStrip(MILESTONES.length);

const live = () => document.querySelector('.caption-current');
const hint = () => document.querySelector('.caption-hint') as HTMLElement;
/** The caption box shows the hint, and no beat's caption. */
const showsHint = () => !hint().hidden && live()?.textContent === '';
/** The beat in heavier ink, if one is shown. */
const lifted = () => {
  const lift = document.querySelector('.strip-lift');
  return lift?.getAttribute('visibility') === 'visible' ? lift : null;
};
/** Where the heavier ink starts, mm. */
const liftedFrom = () =>
  Number(document.querySelector('.strip-lift rect')?.getAttribute('x'));
const trace = () => document.querySelector('.strip-trace')?.getAttribute('d');
const strip = () => document.querySelector('.strip') as HTMLElement;
const beatButtons = () => [
  ...document.querySelectorAll<HTMLButtonElement>('.strip-beat'),
];
const pointer = (
  type: string,
  target: Element,
  pointerType = 'mouse',
  [clientX, clientY] = [0, 0],
) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, pointerType, clientX, clientY }),
  );
/** Moves on to a beat and stays long enough for it to take the caption. */
const hover = (target: Element) => {
  pointer('pointerover', target);
  vi.advanceTimersByTime(120);
};
const caption = (i: number) =>
  `${MILESTONES[i].label}. ${plain(MILESTONES[i].text)}`;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('rhythm strip', () => {
  beforeEach(() => {
    loadHome();
  });

  it('renders one labelled hit area per milestone', () => {
    expect(beatButtons()).toHaveLength(MILESTONES.length);
    const labels = beatButtons().map((b) => b.getAttribute('aria-label'));
    expect(labels).toContain(
      'Nov 2025: Joined the Arbutus Volunteer Fire Department. Cleared as an EMT provider in March 2026.',
    );
    expect(labels.some((l) => /^Apr 2026: .*Best Poster/.test(l ?? ''))).toBe(
      true,
    );
    // Labels are read as plain text, links and all.
    expect(labels).toContain(
      'Aug 2024: Joined the Thakor Lab, where I study whether ultrasound can steady blood pressure after a spinal cord injury.',
    );
    expect(labels.join('')).not.toMatch(/[[\]()]http/);
  });

  it('starts with the hint in the caption and no selection dot', () => {
    expect(showsHint()).toBe(true);
    // Each says what works on its screen; CSS shows one.
    expect(hint().querySelector('.hint-mouse')?.textContent).toBe(HINT.text);
    expect(hint().querySelector('.hint-touch')?.textContent).toBe(HINT.touch);
    expect(lifted()).toBeNull();
  });

  it.each([
    ['hover', hover],
    [
      'focus',
      (el: Element) =>
        el.dispatchEvent(new FocusEvent('focusin', { bubbles: true })),
    ],
    [
      'tap',
      (el: Element) =>
        el.dispatchEvent(new MouseEvent('click', { bubbles: true })),
    ],
  ])('lifts only the beat and moves the caption on %s', (_, act) => {
    const before = trace();
    beatButtons().forEach((button, i) => {
      act(button);
      expect(live()?.textContent).toBe(caption(i));
      expect(showsHint()).toBe(false);
      expect(lifted()).not.toBeNull();
      expect(liftedFrom()).toBeCloseTo(Number(button.dataset.p) - 0.4, 3);
      expect(button.getAttribute('aria-selected')).toBe('true');
      expect(
        beatButtons().filter((b) => b.getAttribute('aria-selected') === 'true'),
      ).toHaveLength(1);
      expect(trace()).toBe(before);
    });
  });

  it('sits each caption under its beat', () => {
    beatButtons().forEach((button, i) => {
      hover(button);
      const at = Number(
        (live() as HTMLElement).style.getPropertyValue('--beat'),
      );
      expect(at).toBeCloseTo(geometry.beats[i].x / STRIP_WIDTH_MM, 4);
    });
  });

  it('keeps the caption as the pointer passes over other beats', () => {
    pointer('pointerover', beatButtons()[3]);
    expect(live()?.textContent).toBe(caption(3)); // the first shows at once
    for (const i of [4, 5, 6]) {
      pointer('pointerover', beatButtons()[i]);
      vi.advanceTimersByTime(60);
      expect(live()?.textContent).toBe(caption(3));
    }
    vi.advanceTimersByTime(60);
    expect(live()?.textContent).toBe(caption(6));
  });

  it('keeps the caption for as long as the pointer heads down to it', () => {
    pointer('pointerover', beatButtons()[12]);
    pointer('pointermove', beatButtons()[12], 'mouse', [1220, 280]);
    // Across the next beat, down and to the left.
    pointer('pointerover', beatButtons()[11]);
    for (let k = 1; k <= 6; k += 1) {
      const to: [number, number] = [1220 - k * 20, 280 + k * 10];
      pointer('pointermove', beatButtons()[11], 'mouse', to);
      vi.advanceTimersByTime(100);
    }
    expect(live()?.textContent).toBe(caption(12));
    // Turning aside to read that beat, it takes over.
    pointer('pointermove', beatButtons()[11], 'mouse', [1090, 341]);
    vi.advanceTimersByTime(120);
    expect(live()?.textContent).toBe(caption(11));
  });

  it('is one tab stop: a listbox whose first beat takes focus', () => {
    expect(strip().getAttribute('role')).toBe('listbox');
    expect(strip().getAttribute('aria-orientation')).toBe('horizontal');
    expect(
      beatButtons().every((b) => b.getAttribute('role') === 'option'),
    ).toBe(true);
    expect(beatButtons().map((b) => b.tabIndex)).toEqual(
      MILESTONES.map((_, i) => (i === 0 ? 0 : -1)),
    );
    // Read once, from the label: the caption is no longer a live region.
    expect(document.querySelector('[aria-live]')).toBeNull();
  });

  it('moves between beats with the arrow keys, Home and End', () => {
    const key = (k: string) =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true }),
      );
    const at = () =>
      beatButtons().indexOf(document.activeElement as HTMLButtonElement);
    beatButtons()[0].focus();
    expect(at()).toBe(0);
    key('ArrowLeft');
    expect(at()).toBe(0);
    key('ArrowRight');
    key('ArrowRight');
    expect(at()).toBe(2);
    expect(live()?.textContent).toBe(caption(2));
    key('End');
    expect(at()).toBe(MILESTONES.length - 1);
    key('ArrowRight');
    expect(at()).toBe(MILESTONES.length - 1);
    key('Home');
    expect(at()).toBe(0);
    key('ArrowRight');
    // Tab returns to the beat focused last.
    expect(beatButtons().filter((b) => b.tabIndex === 0)).toEqual([
      beatButtons()[1],
    ]);
  });

  it('returns to the hint when the pointer leaves the strip', () => {
    pointer('pointerover', beatButtons()[3]);
    expect(lifted()).not.toBeNull();
    strip().dispatchEvent(
      new PointerEvent('pointerleave', { pointerType: 'mouse' }),
    );
    expect(lifted()).toBeNull();
    expect(showsHint()).toBe(true);
  });

  it('returns to the hint when focus moves past the strip', () => {
    const after = document.createElement('a');
    document.body.append(after);
    const last = beatButtons().at(-1) as HTMLButtonElement;
    last.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(lifted()).not.toBeNull();
    last.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: after }),
    );
    expect(lifted()).toBeNull();
  });

  it('ignores touch pointers entering a beat: fingers tap it, or drag the paper', () => {
    pointer('pointerover', beatButtons()[0], 'touch');
    expect(lifted()).toBeNull();
  });

  it('returns to the hint on a tap outside the strip, but not a scroll', () => {
    pointer('pointerdown', beatButtons()[2], 'touch');
    beatButtons()[2].dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 }),
    );
    // Scrolling the page: the browser cancels the pointer.
    pointer('pointerdown', document.body, 'touch');
    pointer('pointercancel', document.body, 'touch');
    pointer('pointerup', document.body, 'touch');
    expect(lifted()).not.toBeNull();
    pointer('pointerdown', document.body, 'touch');
    pointer('pointerup', document.body, 'touch');
    expect(lifted()).toBeNull();
    expect(location.hash).toBe('');
  });

  it('lets other scripts hold a beat, and let go, with strip:hold', () => {
    strip().dispatchEvent(new CustomEvent('strip:hold', { detail: 4 }));
    expect(live()?.textContent).toBe(caption(4));
    expect(location.hash).toBe('');
    strip().dispatchEvent(new CustomEvent('strip:hold', { detail: -1 }));
    expect(lifted()).toBeNull();
  });

  it('keeps each beat unselectable until the pen has drawn its R peak', () => {
    const delays = beatButtons().map((b) => parseFloat(b.style.animationDelay));
    const reveal = document.querySelector('.strip-reveal') as SVGRectElement;
    const seconds = parseFloat(reveal.style.animationDuration);
    const clipWidth = Number(reveal.getAttribute('width'));
    delays.forEach((delay, i) => {
      expect(delay).toBeCloseTo((seconds * geometry.beats[i].x) / clipWidth, 3);
    });
    expect(delays[0]).toBeGreaterThan(0);
    expect(delays.at(-1)).toBeLessThan(seconds);
  });

  it('prints year labels under the beats that carry a tick', () => {
    const ticks = [...document.querySelectorAll<HTMLElement>('.strip-tick')];
    const expected = MILESTONES.flatMap((m, i) =>
      m.tick ? [[m.tick, (geometry.beats[i].x / 250) * 100]] : [],
    );
    expect(ticks.map((t) => t.textContent)).toEqual(expected.map((e) => e[0]));
    ticks.forEach((t, i) => {
      expect(parseFloat(t.style.left)).toBeCloseTo(Number(expected[i][1]), 3);
    });
  });
});

describe('holding a beat', () => {
  const click = (target: Element, detail = 1) =>
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
  const box = () => document.querySelector('.caption-box') as HTMLElement;
  const leave = (from: Element, to: Element | null) =>
    from.dispatchEvent(
      new PointerEvent('pointerleave', {
        pointerType: 'mouse',
        relatedTarget: to,
      }),
    );
  const held = () => document.querySelectorAll('.strip-beat--held');

  it('keeps a clicked beat in the caption, with its links, after the pointer moves on', () => {
    loadHome();
    pointer('pointerover', beatButtons()[2]);
    click(beatButtons()[2]);
    // The address never changes, so a reload always opens the same way.
    expect(location.hash).toBe('');
    expect([...held()]).toEqual([beatButtons()[2]]);
    // Hovering another beat previews it; leaving comes back to the held one.
    hover(beatButtons()[5]);
    expect(live()?.textContent).toBe(caption(5));
    leave(strip(), null);
    expect(live()?.textContent).toBe(caption(2));
    expect(liftedFrom()).toBeCloseTo(
      Number(beatButtons()[2].dataset.p) - 0.4,
      3,
    );
    const link = live()?.querySelector('a');
    expect(link?.textContent).toBe('Thakor Lab');
    expect(link?.getAttribute('href')).toBe(
      'https://neuroengineering.bme.jhu.edu/',
    );
  });

  it('keeps holding when the held beat is clicked again, and lets go on Escape', () => {
    loadHome();
    const changes: number[] = [];
    strip().addEventListener('strip:held', (event) => {
      changes.push((event as CustomEvent<number>).detail);
    });
    pointer('pointerover', beatButtons()[6]);
    click(beatButtons()[6]);
    // Another click marks it up again (marks.js); it stays held.
    click(beatButtons()[6]);
    expect([...held()]).toEqual([beatButtons()[6]]);
    expect(live()?.textContent).toBe(caption(6));
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(held()).toHaveLength(0);
    expect(lifted()).toBeNull();
    // The pen hears of each change of hold, once.
    expect(changes).toEqual([6, -1]);
  });

  it('holds from the keyboard, so Tab can go on into the caption', () => {
    loadHome();
    const beat = beatButtons()[8];
    beat.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    click(beat, 0); // Enter
    expect(beat.classList).toContain('strip-beat--held');
    const link = live()?.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(
      'https://doi.org/10.1038/s41598-025-25330-8',
    );
    beat.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: link }),
    );
    expect(live()?.textContent).toBe(caption(8));
  });

  it('treats the caption as part of the strip', () => {
    loadHome();
    const after = document.createElement('a');
    document.body.append(after);
    // Unheld, a preview survives the move down into its caption...
    pointer('pointerover', beatButtons()[13]);
    leave(strip(), box());
    expect(live()?.textContent).toBe(caption(13));
    // ...and focus can move into its links.
    beatButtons()[13].dispatchEvent(
      new FocusEvent('focusout', {
        bubbles: true,
        relatedTarget: live()?.querySelector('a') ?? null,
      }),
    );
    expect(live()?.textContent).toBe(caption(13));
    // Leaving the caption for the page goes back to the hint.
    leave(box(), after);
    expect(lifted()).toBeNull();
    expect(showsHint()).toBe(true);
    // A click in the caption keeps a held beat; one on the page lets go.
    click(beatButtons()[13]);
    pointer('pointerdown', box());
    pointer('pointerup', box());
    expect(held()).toHaveLength(1);
    pointer('pointerdown', after);
    pointer('pointerup', after);
    expect(held()).toHaveLength(0);
  });

  it('ignores a name in the address: the page opens as usual', () => {
    loadHome({ hash: '#nature-bme' });
    expect(held()).toHaveLength(0);
    expect(showsHint()).toBe(true);
    location.hash = '#rugby';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(held()).toHaveLength(0);
  });
});

describe('rhythm strip on a phone', () => {
  const scroller = () => document.querySelector('.strip-scroller') as Element;
  const down = (pointerType = 'touch') =>
    pointer('pointerdown', scroller(), pointerType);
  const tap = (i: number) => {
    pointer('pointerdown', beatButtons()[i], 'touch');
    beatButtons()[i].dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 }),
    );
  };
  /** The shown beat, or -1. */
  const at = () =>
    beatButtons().findIndex((b) => b.getAttribute('aria-selected') === 'true');

  // A 900 px strip in a 390 px scroller: 510 px of scroll. RTL, so the
  // right end is 0 and the left end is -510.
  const setup = (hash = '') => {
    const state = { progress: 0, left: 0, view: 390 };
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    loadHome({
      hash,
      before: () => {
        Object.defineProperties(scroller(), {
          scrollWidth: { value: 900 },
          clientWidth: { get: () => state.view },
          scrollLeft: {
            get: () => state.left,
            set: (value: number) => {
              state.left = value;
            },
          },
        });
        Object.defineProperty(strip(), 'clientWidth', { value: 900 });
        Element.prototype.getAnimations = () =>
          [
            {
              effect: {
                getComputedTiming: () => ({ progress: state.progress }),
              },
            },
          ] as unknown as Animation[];
        window.requestAnimationFrame = (callback) => {
          id += 1;
          frames.set(id, callback);
          return id;
        };
        window.cancelAnimationFrame = (which) => {
          frames.delete(which);
        };
      },
    });
    const reveal = document.querySelector('.strip-reveal');
    const printed =
      (Number(reveal?.getAttribute('width')) / STRIP_WIDTH_MM) * 900;
    /** Advance the print to this share and run the next frame. */
    const print = (progress: number) => {
      state.progress = progress;
      const due = [...frames.values()];
      frames.clear();
      for (const frame of due) frame(0);
      return state.left;
    };
    /** Scrolls to here a few pixels at a time; the beats shown on the way. */
    const scrollTo = (left: number) => {
      const passed: number[] = [];
      while (state.left !== left) {
        const step = Math.max(-3, Math.min(3, left - state.left));
        state.left += step;
        scroller().dispatchEvent(new Event('scroll'));
        if (at() >= 0 && at() !== passed.at(-1)) passed.push(at());
      }
      return passed;
    };
    return { state, frames, printed, print, scrollTo };
  };
  const NEWEST = MILESTONES.length - 1;
  const forward = [...MILESTONES.keys()];
  const back = [...forward].reverse();

  it('follows the pen while it prints and rests on the latest beats', () => {
    const { state, frames, printed, print } = setup();
    expect(state.left).toBe(-510); // opens on the oldest beats
    expect(print(0.3)).toBe(-510); // the pen crosses the first screen
    expect(print(0.75)).toBeCloseTo(-0.25 * printed);
    expect(print(0.9)).toBeCloseTo(-0.1 * printed);
    expect(print(1)).toBe(-0);
    expect(frames.size).toBe(0);
  });

  it('rides to the latest beats whatever the address names', () => {
    const { frames, print } = setup('#rugby');
    expect(print(1)).toBe(-0);
    expect(frames.size).toBe(0);
  });

  it('hands the scroller back as soon as the reader touches it', () => {
    const { state, print } = setup();
    print(0.75);
    const left = state.left;
    down();
    expect(print(0.9)).toBe(left);
  });

  it('goes back to follow the pen when fresh paper prints', () => {
    const { state, frames, printed, print } = setup();
    print(1);
    down(); // the tap that tore the old sheet off
    state.progress = 0;
    strip().dispatchEvent(new CustomEvent('strip:print'));
    expect(state.left).toBe(-510);
    expect(print(0.75)).toBeCloseTo(-0.25 * printed);
    // The print moves the paper, not that finger: no beat is read.
    scroller().dispatchEvent(new Event('scroll'));
    expect(showsHint()).toBe(true);
    expect(print(1)).toBe(-0);
    expect(frames.size).toBe(0);
  });

  it('reads every beat in turn as the paper is dragged, there and back', () => {
    const { print, scrollTo } = setup();
    print(1);
    down();
    expect(scrollTo(-510)).toEqual(back);
    expect(live()?.textContent).toBe(caption(0));
    down();
    expect(scrollTo(0)).toEqual(forward);
    // Held, so a tap elsewhere lets go as it does after a tap on a beat.
    expect(beatButtons()[NEWEST].classList).toContain('strip-beat--held');
    pointer('pointerdown', document.body, 'touch');
    pointer('pointerup', document.body, 'touch');
    expect(showsHint()).toBe(true);
  });

  it('picks up a drag from the beat that’s showing', () => {
    const { print, scrollTo } = setup();
    print(1);
    tap(10);
    down();
    expect(scrollTo(-3)).toEqual([10]);
    expect(scrollTo(-510)).toEqual(back.slice(back.indexOf(10)));
    tap(2); // with the paper at its left end
    down();
    expect(scrollTo(0)).toEqual(forward.slice(2));
  });

  it('keeps the caption when anything but a finger moves the paper', () => {
    const { state, print, scrollTo } = setup();
    print(0.5);
    scroller().dispatchEvent(new Event('scroll')); // the print
    down('mouse');
    scrollTo(-100);
    expect(showsHint()).toBe(true);
    // Focus from the keyboard or a screen reader, which scrolls to the beat.
    tap(12);
    beatButtons()[4].dispatchEvent(
      new FocusEvent('focusin', { bubbles: true }),
    );
    scrollTo(-400);
    expect(at()).toBe(4);
    // Turning the phone.
    down();
    state.view = 844;
    scrollTo(-56);
    expect(at()).toBe(4);
  });
});
