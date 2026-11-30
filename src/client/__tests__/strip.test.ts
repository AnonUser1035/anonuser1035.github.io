import { beforeEach, describe, expect, it } from 'vitest';

import { HINT, MILESTONES } from '../../data/content.ts';
import { buildStrip, STRIP_WIDTH_MM } from '../../lib/ecg.ts';
import { plain } from '../../render/html.ts';
import { loadHome } from './page.ts';

const geometry = buildStrip(MILESTONES.length);

const live = () => document.querySelector('.caption-current');
const hint = () => document.querySelector('.caption-hint') as HTMLElement;
const marker = () => document.querySelector('.strip-marker');
const trace = () => document.querySelector('.strip-trace')?.getAttribute('d');
const strip = () => document.querySelector('.strip') as HTMLElement;
const beatButtons = () => [
  ...document.querySelectorAll<HTMLButtonElement>('.strip-beat'),
];
const pointer = (type: string, target: Element, pointerType = 'mouse') =>
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType }));
const caption = (i: number) =>
  `${MILESTONES[i].label}. ${plain(MILESTONES[i].text)}`;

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
      'Aug 2024: Joined the Thakor Lab: focused ultrasound and autonomic control after spinal cord injury.',
    );
    expect(labels.join('')).not.toMatch(/[[\]()]http/);
  });

  it('starts with the hint in the caption and no selection dot', () => {
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toContain(HINT.text);
    expect(live()?.textContent).toBe('');
    expect(marker()).toBeNull();
  });

  it.each([
    ['hover', (el: Element) => pointer('pointerover', el)],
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
  ])('moves only the dot and caption on %s', (_, act) => {
    const before = trace();
    beatButtons().forEach((button, i) => {
      act(button);
      expect(live()?.textContent).toBe(caption(i));
      expect(hint().hidden).toBe(true);
      expect(Number(marker()?.getAttribute('cx'))).toBeCloseTo(
        geometry.beats[i].x,
        3,
      );
      expect(marker()?.getAttribute('cy')).toBe('7');
      expect(button.getAttribute('aria-selected')).toBe('true');
      expect(
        beatButtons().filter((b) => b.getAttribute('aria-selected') === 'true'),
      ).toHaveLength(1);
      expect(trace()).toBe(before);
    });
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
    expect(marker()).not.toBeNull();
    strip().dispatchEvent(
      new PointerEvent('pointerleave', { pointerType: 'mouse' }),
    );
    expect(marker()).toBeNull();
    expect(hint().hidden).toBe(false);
  });

  it('returns to the hint when focus moves past the strip', () => {
    const after = document.createElement('a');
    document.body.append(after);
    const last = beatButtons().at(-1) as HTMLButtonElement;
    last.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(marker()).not.toBeNull();
    last.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: after }),
    );
    expect(marker()).toBeNull();
  });

  it('ignores touch pointers entering a beat, so drag-scrolling keeps the hint', () => {
    pointer('pointerover', beatButtons()[0], 'touch');
    expect(marker()).toBeNull();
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
    expect(marker()).not.toBeNull();
    pointer('pointerdown', document.body, 'touch');
    pointer('pointerup', document.body, 'touch');
    expect(marker()).toBeNull();
    expect(location.hash).toBe('');
  });

  it('lets other scripts hold a beat, and let go, with strip:hold', () => {
    strip().dispatchEvent(new CustomEvent('strip:hold', { detail: 4 }));
    expect(live()?.textContent).toBe(caption(4));
    expect(location.hash).toBe(`#${MILESTONES[4].id}`);
    strip().dispatchEvent(new CustomEvent('strip:hold', { detail: -1 }));
    expect(marker()).toBeNull();
    expect(location.hash).toBe('');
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
  const marks = () => document.querySelectorAll('.strip-hold');

  it('keeps a clicked beat in the caption, with its links, after the pointer moves on', () => {
    const { animations } = loadHome();
    pointer('pointerover', beatButtons()[2]);
    click(beatButtons()[2]);
    expect(location.hash).toBe('#thakor-lab');
    expect([...held()]).toEqual([beatButtons()[2]]);
    // Hovering another beat previews it; leaving comes back to the held one.
    pointer('pointerover', beatButtons()[5]);
    expect(live()?.textContent).toBe(caption(5));
    leave(strip(), null);
    expect(live()?.textContent).toBe(caption(2));
    expect(Number(marker()?.getAttribute('cx'))).toBeCloseTo(
      geometry.beats[2].x,
      3,
    );
    const link = live()?.querySelector('a');
    expect(link?.textContent).toBe('Thakor Lab');
    expect(link?.getAttribute('href')).toBe(
      'https://neuroengineering.bme.jhu.edu/',
    );
    // The pen retraces it in crimson, from the P wave to the end of the T.
    expect(marks()).toHaveLength(1);
    const clip = document.querySelector(
      `clipPath[id="${marks()[0].getAttribute('clip-path')?.slice(5, -1)}"] rect`,
    );
    const beat = beatButtons()[2];
    expect(clip?.getAttribute('x')).toBe(beat.dataset.p);
    expect(
      Number(clip?.getAttribute('x')) + Number(clip?.getAttribute('width')),
    ).toBeCloseTo(Number(beat.dataset.t), 3);
    expect(animations.at(-1)?.target).toBe(clip);
  });

  it('lets go when the held beat is clicked again, or on Escape', () => {
    const { animations } = loadHome();
    pointer('pointerover', beatButtons()[6]);
    click(beatButtons()[6]);
    click(beatButtons()[6]);
    expect(held()).toHaveLength(0);
    expect(location.hash).toBe('');
    // Still under the pointer, so still shown; the mark fades.
    expect(live()?.textContent).toBe(caption(6));
    for (const animation of animations) animation.finish();
    expect(marks()).toHaveLength(0);
    expect(document.querySelectorAll('[id^="strip-hold-"]')).toHaveLength(0);

    click(beatButtons()[6]);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(held()).toHaveLength(0);
    expect(marker()).toBeNull();
  });

  it('holds from the keyboard, so Tab can go on into the caption', () => {
    loadHome();
    const beat = beatButtons()[8];
    beat.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    click(beat, 0); // Enter
    expect(location.hash).toBe('#scientific-reports');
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
    expect(marker()).toBeNull();
    expect(hint().hidden).toBe(false);
    // A click in the caption keeps a held beat; one on the page lets go.
    click(beatButtons()[13]);
    pointer('pointerdown', box());
    pointer('pointerup', box());
    expect(held()).toHaveLength(1);
    pointer('pointerdown', after);
    pointer('pointerup', after);
    expect(held()).toHaveLength(0);
  });

  it('opens on the beat a link names, once the pen has printed it', () => {
    let beat: HTMLElement | undefined;
    loadHome({
      hash: '#nature-bme',
      before: () => {
        beat = beatButtons()[12];
        beat.style.visibility = 'hidden'; // not printed yet
      },
    });
    expect(held()).toHaveLength(0);
    expect(hint().hidden).toBe(false);
    if (!beat) throw new Error('no beat');
    beat.style.visibility = '';
    beat.dispatchEvent(new Event('animationend'));
    expect([...held()]).toEqual([beat]);
    expect(live()?.textContent).toBe(caption(12));
    expect(location.hash).toBe('#nature-bme');
  });

  it('follows the address when it changes, and ignores names it doesn’t know', () => {
    loadHome({ hash: '#not-a-moment' });
    expect(held()).toHaveLength(0);
    location.hash = '#rugby';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect([...held()]).toEqual([beatButtons()[3]]);
    history.replaceState(null, '', '/');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(held()).toHaveLength(0);
    expect(marker()).toBeNull();
  });

  it('marks the held beat without motion when motion is reduced', () => {
    const { animations } = loadHome({ reducedMotion: true });
    click(beatButtons()[4]);
    click(beatButtons()[9]);
    expect(marks()).toHaveLength(1);
    expect(document.querySelectorAll('[id^="strip-hold-"]')).toHaveLength(1);
    expect(animations).toHaveLength(0);
  });
});

describe('rhythm strip on a phone', () => {
  // A 900 px strip in a 390 px scroller: 510 px of scroll. RTL, so the
  // right end is 0 and the left end is -510.
  const setup = (hash = '') => {
    const state = { progress: 0, left: 0 };
    const frames: FrameRequestCallback[] = [];
    loadHome({
      hash,
      before: () => {
        const scroller = document.querySelector('.strip-scroller');
        Object.defineProperties(scroller, {
          scrollWidth: { value: 900 },
          clientWidth: { value: 390 },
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
        window.requestAnimationFrame = (callback) => frames.push(callback);
        window.cancelAnimationFrame = () => {
          frames.length = 0;
        };
      },
    });
    const reveal = document.querySelector('.strip-reveal');
    const printed =
      (Number(reveal?.getAttribute('width')) / STRIP_WIDTH_MM) * 900;
    /** Advance the print to this share and run the next frame. */
    const at = (progress: number) => {
      state.progress = progress;
      frames.shift()?.(0);
      return state.left;
    };
    return { state, frames, printed, at };
  };

  it('follows the pen while it prints and rests on the latest beats', () => {
    const { state, frames, printed, at } = setup();
    expect(state.left).toBe(-510); // opens on the oldest beats
    expect(at(0.3)).toBe(-510); // the pen crosses the first screen
    expect(at(0.75)).toBeCloseTo(-0.25 * printed);
    expect(at(0.9)).toBeCloseTo(-0.1 * printed);
    expect(at(1)).toBe(-0);
    expect(frames).toHaveLength(0);
  });

  it('stops on the beat a link names', () => {
    const { state, frames, printed, at } = setup('#rugby');
    const reveal = document.querySelector('.strip-reveal');
    const end = geometry.beats[3].x / Number(reveal?.getAttribute('width'));
    at(end - 0.01);
    expect(frames).toHaveLength(1);
    expect(at(end + 0.2)).toBeCloseTo(-Math.min(510, (1 - end) * printed));
    expect(frames).toHaveLength(0);
    expect(state.left).toBeLessThan(0);
  });

  it('hands the scroller back as soon as the reader touches it', () => {
    const { state, frames, at } = setup();
    at(0.75);
    const left = state.left;
    document
      .querySelector('.strip-scroller')
      ?.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'touch' }),
      );
    expect(frames).toHaveLength(0);
    expect(at(0.9)).toBe(left);
  });
});
