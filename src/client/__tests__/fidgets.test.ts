import { describe, expect, it } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import { loadHome } from './page.ts';

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector(selector) as T;
const $$ = (selector: string) => [...document.querySelectorAll(selector)];
const beat = (i: number) => $$('.strip-beat')[i] as HTMLElement;
const pointer = (type: string, target: Element, init: PointerEventInit = {}) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, pointerType: 'mouse', ...init }),
  );
/** A pointer click (detail 1); keyboard activation has detail 0. */
const click = (target: Element, detail = 1) =>
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));

describe('the easter egg', () => {
  it('adds no tab stop and stays hidden from screen readers', () => {
    loadHome();
    const focusable = $$('.strip button, .strip [tabindex]');
    expect(focusable).toHaveLength(MILESTONES.length);
    expect(
      focusable.filter((el) => el.getAttribute('tabindex') === '0'),
    ).toHaveLength(1);
    for (const el of $$('.strip-pen-hit')) {
      expect(el.tagName).toBe('SPAN');
      expect(el.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('leave the signal’s size alone: no handle, the paper as printed', () => {
    loadHome();
    expect($('.strip-cal')).toBeNull();
    expect($('.strip').style.getPropertyValue('--gain')).toBe('');
    expect($('.strip-print--speed').textContent).toBe('25 mm/s · 10 mm/mV');
  });

  it('tear off the printout from the pen dot and print fresh paper after', () => {
    const { animations, prints } = loadHome();
    pointer('pointerover', beat(5));
    click(beat(5));
    expect(beat(5).classList).toContain('strip-beat--held');
    click($('.strip-pen-hit'));

    const torn = $('.strip-torn');
    expect(torn.getAttribute('aria-hidden')).toBe('true');
    expect($('.strip-torn-paper').style.clipPath).toMatch(/^polygon\(/);
    expect(torn.querySelector('.strip-trace')?.hasAttribute('clip-path')).toBe(
      false,
    );
    expect(
      torn.querySelector('.strip-marker, .strip-pen, .strip-hold'),
    ).toBeNull();
    expect($('.strip-marker')).toBeNull();
    // The held beat goes with the old paper.
    expect(
      $$('.strip-hold, [id^="strip-hold-"], .strip-beat--held'),
    ).toHaveLength(0);
    expect(prints.every((p) => p.currentTime === 0 && !p.playing)).toBe(true);

    click($('.strip-pen-hit')); // ignored mid-tear
    expect($$('.strip-torn')).toHaveLength(1);

    animations.find((a) => a.target === torn)?.finish();
    expect($('.strip-torn')).toBeNull();
    expect(prints.every((p) => p.playing)).toBe(true);
  });

  it('leave everything else as it is: a clean slate for the pen', () => {
    loadHome();
    pointer('pointerover', beat(3));
    // Holding and letting go on the dot: no ping.
    pointer('pointerdown', beat(3), { clientX: 0, clientY: 0 });
    click(beat(3));
    click(beat(3));
    const tick = $$('.strip-tick').find((t) => t.textContent === '2025');
    click(tick as Element);
    click($('.signature'));
    click($('.name'));
    expect($('.strip-ping, .strip-torn')).toBeNull();
    expect($('.signature').classList.contains('is-inking')).toBe(false);
    expect($('.name').innerHTML).toBe('Ryan S. Bohluli');
    expect($$('.strip-beat--held')).toHaveLength(0);
  });

  it('respect reduced motion', () => {
    const { animations } = loadHome({ reducedMotion: true });
    pointer('pointerover', beat(3));
    click(beat(3));
    click($('.strip-pen-hit'));
    expect(animations).toHaveLength(0);
    // The beat is still held and marked, just without motion: with nothing
    // to print, the pen dot doesn't tear or let go.
    expect($$('.strip-hold')).toHaveLength(1);
    expect(beat(3).classList).toContain('strip-beat--held');
    expect($('.strip-torn')).toBeNull();
  });
});
