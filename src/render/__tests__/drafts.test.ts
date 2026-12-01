import { describe, expect, it } from 'vitest';

import { DRAFTS, FOOTER, MILESTONES } from '../../data/content.ts';
import { draftLetter } from '../drafts.ts';
import { home } from '../pages.ts';

const now = new Date('2026-11-26T00:00:00Z');
const parse = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html');
const reel = parse(home(now));
const usual = parse(home(now, { reel: false }));
const squash = (text: string | null | undefined) =>
  (text ?? '').replace(/\s+/g, ' ').trim();

/** The reel's letter as it shows without script: nothing struck. */
function today() {
  const copy = reel.querySelector('.letter')?.cloneNode(true) as Element;
  for (const struck of copy.querySelectorAll('[data-until]')) struck.remove();
  return copy;
}

describe('the letter as it was', () => {
  it('ends on today’s letter, word for word and link for link', () => {
    const letter = today();
    const plain = usual.querySelector('.letter');
    expect(squash(letter.textContent)).toBe(squash(plain?.textContent));
    const links = (el: Element | null | undefined) =>
      [...(el?.querySelectorAll('a') ?? [])].map(
        (a) => `${a.textContent} ${a.getAttribute('href')}`,
      );
    expect(links(letter)).toEqual(links(plain));
    expect(letter.querySelector('.lead')).not.toBeNull();
    expect(letter.querySelectorAll('.selected-work li')).toHaveLength(4);
  });

  it('carries every version, each marked with when it was written or struck', () => {
    const struck = [...reel.querySelectorAll('[data-until]')].map((el) =>
      squash(el.textContent),
    );
    expect(struck).toEqual(
      expect.arrayContaining([
        'live in Dallas.',
        'freshman',
        'sophomore',
        'junior',
        'training as',
      ]),
    );
    for (const el of reel.querySelectorAll('[data-from], [data-until]')) {
      for (const key of ['from', 'until']) {
        const value = (el as HTMLElement).dataset[key];
        if (value) expect(value).toMatch(/^-?\d+\.\d+$/);
      }
    }
    // The opening line is finished last, at Now.
    const last = MILESTONES.length - 1;
    expect(
      reel.querySelector(`.lead [data-from^="${last}."]`)?.textContent,
    ).toBe(', mostly by trying to read it before something goes wrong');
  });

  it('has the opening write the greeting and contact, and signs it at Now', () => {
    expect(reel.querySelector('.lead')?.getAttribute('data-from')).toBe('-3.0');
    const contact = [...reel.querySelectorAll('.letter > p')].at(-1);
    expect(contact?.textContent).toMatch(/^The best way to reach me/);
    expect(contact?.getAttribute('data-from')).toBe('-2.0');
    // After Now's own changes.
    const last = MILESTONES.length - 1;
    const steps = DRAFTS[MILESTONES[last].id]?.changes?.length;
    expect(reel.querySelector('.closing')?.getAttribute('data-from')).toBe(
      `${last}.${steps}`,
    );
  });

  it('never adds anything only to take it out again', () => {
    for (const el of reel.querySelectorAll('[data-from][data-until]')) {
      // Written and later struck: only a line growing into the next one.
      expect(squash(el.textContent)).toMatch(
        /^(freshman|sophomore|junior|This summer I started|I’ve joined the Mysore Lab\.)/,
      );
    }
    expect(reel.querySelector('.selected-work li[data-until]')).toBeNull();
  });

  it('only changes the letter at moments on the strip', () => {
    const ids = MILESTONES.map((m) => m.id);
    for (const id of Object.keys(DRAFTS)) expect(ids).toContain(id);
    expect(() => draftLetter()).not.toThrow();
  });

  it('dates the letter once, with today’s line, never a line per beat', () => {
    const dateline = reel.querySelector<HTMLElement>('.dateline');
    expect(dateline?.textContent).toBe(`${FOOTER}, November 2026`);
    expect(dateline?.hasAttribute('data-dates')).toBe(false);
  });

  it('keeps the dev mockups on the usual letter', () => {
    expect(usual.querySelector('.rev, [data-dates]')).toBeNull();
  });
});
