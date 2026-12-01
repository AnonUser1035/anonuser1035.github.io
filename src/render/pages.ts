/** The three pages: the letter, /talks/, and the 404. */
import {
  FOOTER,
  LEAD,
  LETTER,
  type LetterBlock,
  MILESTONES,
  NAME,
  PROFILES,
  SIGNATURE,
} from '../data/content.ts';
import { AUTHOR_KEY, TALKS, type Talk } from '../data/talks.ts';
import { SITE_URL } from '../site.ts';
import { datelines, draftLetter, FRAME, when } from './drafts.ts';
import { esc, inline, jsonLd } from './html.ts';
import { strip } from './strip.ts';

const person = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: NAME,
  // Keeps search engines linking the pre-middle-initial name to this profile.
  alternateName: 'Ryan Bohluli',
  url: SITE_URL,
  image: `${SITE_URL}/images/portrait.jpg`,
  sameAs: [PROFILES.linkedin, PROFILES.scholar, PROFILES.orcid],
  affiliation: {
    '@type': 'CollegeOrUniversity',
    name: 'Johns Hopkins University',
    url: 'https://www.jhu.edu/',
  },
};

function block(item: LetterBlock): string {
  if (typeof item === 'string') return `<p>${inline(item)}</p>`;
  const works = item.works
    .map(
      (w) =>
        `<li><a href="${esc(w.href)}">${esc(w.title)}</a><span class="venue">${esc(w.venue)}</span></li>`,
    )
    .join('');
  return `<p class="work-intro">${esc(item.intro)}</p><ul class="selected-work">${works}</ul>`;
}

/** "November 2026": when the letter was last built, in Dallas time. */
export const dated = (now: Date) =>
  now.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Chicago',
  });

/**
 * Scroll stops for the reel (see src/client/reel.js): the landing, then one
 * per beat.
 */
const reelStops = () =>
  `<div class="reel-stops" style="--n:${MILESTONES.length}" aria-hidden="true">` +
  Array.from(
    { length: MILESTONES.length + 1 },
    (_, k) => `<span class="reel-stop" style="--k:${k}"></span>`,
  ).join('') +
  '</div>';

/**
 * @param reel The homepage opens as the reel: scrolling the page prints the
 *   strip, with a stop at every beat, and the letter under it is written
 *   the way it read at each beat (src/client/drafts.js). Off for the dev
 *   mockups, which show the usual page.
 */
export function home(now: Date, { reel = true } = {}): string {
  const top = `<h1 class="name column">${esc(NAME)}</h1>` + strip();
  const today = `${FOOTER}, ${dated(now)}`;
  // Signed off with a small mounted portrait beside the name and dateline.
  // In the reel the sign-off is the opening's last beat, and the dateline
  // carries the line for every beat.
  const closing = (reel = false) =>
    (reel
      ? `<footer class="closing column rev"${when('from', FRAME.closing)}>`
      : '<footer class="closing column">') +
    '<div class="sign-off">' +
    `<img class="portrait" src="/images/portrait-small.jpg" width="120" height="150" alt="Portrait of ${esc(NAME)}" loading="lazy" decoding="async">` +
    `<div><p class="signature">${esc(SIGNATURE)}</p>` +
    `<p class="dateline"${reel ? ` data-dates="${esc(JSON.stringify(datelines(today)))}"` : ''}>${esc(today)}</p></div>` +
    '</div></footer>';
  if (!reel) {
    const letter =
      '<div class="letter column">' +
      `<p class="lead">${esc(LEAD)}</p>` +
      LETTER.map(block).join('') +
      '</div>';
    return `<main class="page">${jsonLd(person)}${top}${letter}${closing()}</main>`;
  }
  // The letter sits in the pinned view, under the caption, on a sheet the
  // reel can slide up to bring a change into view.
  const letter =
    `<div class="letter column">${draftLetter()}</div>` + closing(true);
  return (
    '<main class="page page--reel">' +
    jsonLd(person) +
    `<div class="reel"><div class="reel-view">${top}` +
    `<div class="reel-letter"><div class="reel-sheet">${letter}</div></div>` +
    // The reel says each beat as it reaches it (reel.js, which makes this a
    // live region while the reel runs): the caption isn't one, so the
    // strip's beats are read once, by label.
    `</div>${reelStops()}<p class="visually-hidden reel-say"></p></div></main>`
  );
}

/** "Venue, 2026. Poster. Award." from the parts that exist. */
export function citationLine({ venue, year, kind, award }: Talk): string {
  return [`${venue}, ${year}`, kind, award]
    .filter(Boolean)
    .map((part) => `${part}.`)
    .join(' ');
}

const authors = (list: string) =>
  list
    .split(AUTHOR_KEY)
    .map(esc)
    .join(`<span class="me">${esc(AUTHOR_KEY)}</span>`);

const nameLink = `<p class="name"><a href="/">${esc(NAME)}</a></p>`;

export function talks(): string {
  const items = TALKS.map(
    (talk) =>
      '<li class="paper">' +
      `<p class="paper-title">${talk.href ? `<a href="${esc(talk.href)}">${esc(talk.title)}</a>` : esc(talk.title)}</p>` +
      `<p class="paper-authors">${authors(talk.authors)}</p>` +
      `<p class="paper-venue">${esc(citationLine(talk))}</p>` +
      '</li>',
  ).join('');
  return (
    '<main class="page page--papers"><div class="column">' +
    nameLink +
    '<h1 class="paper-group-name">Talks and posters</h1>' +
    `<p class="talks-note">${inline(`Publications are on [Google Scholar](${PROFILES.scholar}) and [ORCID](${PROFILES.orcid}).`)}</p>` +
    `<ul class="paper-list">${items}</ul>` +
    '</div></main>'
  );
}

export function notFound(): string {
  return (
    '<main class="page page--papers"><div class="column">' +
    nameLink +
    '<p class="body-text">The page you’re looking for doesn’t exist or has been moved.</p>' +
    '</div></main>'
  );
}

export function sitemap(lastModified: Date): string {
  const url = (loc: string, priority: number) =>
    `<url><loc>${loc}</loc><lastmod>${lastModified.toISOString()}</lastmod><changefreq>monthly</changefreq><priority>${priority}</priority></url>`;
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    url(SITE_URL, 1) +
    url(`${SITE_URL}/talks/`, 0.6) +
    '</urlset>\n'
  );
}
