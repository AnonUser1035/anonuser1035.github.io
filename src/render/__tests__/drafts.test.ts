import { describe, expect, it } from 'vitest';

import { DRAFTS, FOOTER, MILESTONES } from '../../data/content.ts';
import { datelines, draftLetter } from '../drafts.ts';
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
        'I play rugby for Hopkins.',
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

  it('has the opening write the frame: greeting, contact, signature', () => {
    expect(reel.querySelector('.lead')?.getAttribute('data-from')).toBe('-4.0');
    const contact = [...reel.querySelectorAll('.letter > p')].at(-1);
    expect(contact?.textContent).toMatch(/^The best way to reach me/);
    expect(contact?.getAttribute('data-from')).toBe('-3.0');
    expect(reel.querySelector('.closing')?.getAttribute('data-from')).toBe(
      '-2.0',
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

  it('dates the letter at every beat, ending on today’s line', () => {
    const today = `${FOOTER}, November 2026`;
    const lines = datelines(today);
    expect(lines).toHaveLength(MILESTONES.length + 1);
    expect(lines[0]).toBe('Written in Dallas, TX, June 2022');
    expect(lines[2]).toBe('Written in Baltimore, MD, August 2023');
    expect(lines.at(-1)).toBe(today);
    const dateline = reel.querySelector<HTMLElement>('.dateline');
    expect(dateline?.textContent).toBe(today);
    expect(JSON.parse(dateline?.dataset.dates ?? '[]')).toEqual(lines);
  });

  it('keeps the dev mockups on the usual letter', () => {
    expect(usual.querySelector('.rev, [data-dates]')).toBeNull();
  });
});
