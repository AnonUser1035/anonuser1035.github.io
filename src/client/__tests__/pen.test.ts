import { describe, expect, it } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import {
  BASELINE_MM,
  buildStrip,
  R_MARKER_Y,
  STRIP_WIDTH_MM,
} from '../../lib/ecg.ts';
import { loadHome } from './page.ts';

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;
const geometry = buildStrip(MILESTONES.length);
const PX_PER_MM = 6;

/** The page with a print to step through by hand, at 6 px a mm. */
const setup = () => {
  const state = { progress: 0 };
  let frame: FrameRequestCallback | undefined;
  loadHome({
    before: () => {
      Object.defineProperty($('.strip'), 'clientWidth', {
        value: STRIP_WIDTH_MM * PX_PER_MM,
      });
      Element.prototype.getAnimations = () =>
        [
          { effect: { getComputedTiming: () => state } },
        ] as unknown as Animation[];
      window.requestAnimationFrame = (callback) => {
        frame = callback;
        return 1;
      };
    },
  });
  const printed = Number($('.strip-reveal').getAttribute('width'));
  /** Prints to x (mm); where the dot is then, mm. */
  const at = (x: number) => {
    state.progress = Math.min(1, x / printed);
    const due = frame;
    frame = undefined;
    due?.(0);
    const [dx, dy] = $('.strip-pen-dot').style.translate.split(' ');
    return {
      x: geometry.pen.x + Number.parseFloat(dx || '0') / PX_PER_MM,
      y: geometry.pen.y + Number.parseFloat(dy || '0') / PX_PER_MM,
    };
  };
  return { state, printed, at, pending: () => frame !== undefined };
};
const riding = () =>
  $('.strip-pen-dot').classList.contains('strip-pen-dot--riding');

describe('the pen', () => {
  it('rides the leading edge of the trace while it prints', () => {
    const { at } = setup();
    expect(riding()).toBe(true);
    for (const { x } of geometry.beats) {
      // Along the baseline before each beat, then up its R wave.
      expect(at(x - 5.5).y).toBeCloseTo(BASELINE_MM, 0);
      const peak = at(x);
      expect(peak.x).toBeCloseTo(x, 3);
      expect(peak.y).toBeCloseTo(R_MARKER_Y, 0);
    }
  });

  it('comes to rest where the trace ends, and blinks', () => {
    const { at, printed, pending } = setup();
    // The clip runs a little past the trace; the dot doesn't.
    expect(at(printed - 0.2).x).toBeCloseTo(geometry.pen.x, 2);
    expect(at(printed)).toEqual({ x: geometry.pen.x, y: geometry.pen.y });
    expect($('.strip-pen-dot').style.translate).toBe('');
    expect(riding()).toBe(false);
    expect(pending()).toBe(false);
  });

  it('rides again on fresh paper', () => {
    const { state, at, printed } = setup();
    at(printed);
    state.progress = 0;
    $('.strip').dispatchEvent(new CustomEvent('strip:print'));
    expect(riding()).toBe(true);
    expect(at(geometry.beats[0].x).x).toBeCloseTo(geometry.beats[0].x, 3);
  });

  it('rests from the start under reduced motion', () => {
    loadHome({ reducedMotion: true });
    expect(riding()).toBe(false);
    expect($('.strip-pen-dot').style.translate).toBe('');
  });
});
