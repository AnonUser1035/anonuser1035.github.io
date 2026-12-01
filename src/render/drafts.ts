/**
 * The letter as it was: replays DRAFTS (src/data/content.ts) from
 * LETTER_START, so the reel can show the letter as it read under every
 * beat. Each piece of text keeps when it was written and when it was struck
 * through, as a moment: the beat's index on the strip and the change's
 * place in that beat's list. The reel's opening writes the letter's frame
 * before the first beat, in beats -4 to -2 (FRAME); -1 is the landing. The page carries every piece
 * at once; CSS shows only today's letter, and src/client/drafts.js shows the
 * pieces that belong to the beat the reel is on.
 */
import {
  type Change,
  DRAFTS,
  LEAD,
  LETTER,
  LETTER_START,
  MILESTONES,
  type SelectedWork,
} from '../data/content.ts';
import { esc, inline, LINK } from './html.ts';

export interface Moment {
  beat: number;
  step: number;
}

interface Piece {
  text: string;
  from: Moment;
  until?: Moment;
  /** Struck through and written over: keeps a space before the new words. */
  then?: boolean;
}
interface Paragraph {
  kind: 'p';
  lead?: boolean;
  from: Moment;
  pieces: Piece[];
}
interface Work {
  work: SelectedWork;
  from: Moment;
  until?: Moment;
}
interface WorkList {
  kind: 'list';
  from: Moment;
  intro: string;
  works: Work[];
}
type Block = Paragraph | WorkList;

/** The opening's beats: the greeting, how to reach Ryan, the signature. */
export const FRAME = {
  lead: { beat: -4, step: 0 },
  letter: { beat: -3, step: 0 },
  closing: { beat: -2, step: 0 },
} satisfies Record<string, Moment>;
const LAST = MILESTONES.length - 1;

const standing = (piece: { until?: Moment }) => !piece.until;
const text = (p: Paragraph) =>
  p.pieces
    .filter(standing)
    .map((piece) => piece.text)
    .join('');
const paragraph = (words: string, from: Moment, lead = false): Paragraph => ({
  kind: 'p',
  lead,
  from,
  pieces: [{ text: words, from }],
});
/** True if no link is cut in two. */
const whole = (words: string) => !/[[\]]/.test(words.replace(LINK, ''));

class DraftError extends Error {
  constructor(message: string) {
    super(`DRAFTS in src/data/content.ts: ${message}`);
  }
}

/** Where `needle` stands in the letter by then: it must appear once. */
function find(blocks: Block[], needle: string) {
  const hits: { block: Block; at: number; work?: Work }[] = [];
  for (const block of blocks) {
    if (block.kind === 'p') {
      const words = text(block);
      for (let at = words.indexOf(needle); at >= 0; ) {
        hits.push({ block, at });
        at = words.indexOf(needle, at + 1);
      }
      continue;
    }
    if (block.intro.includes(needle)) hits.push({ block, at: -1 });
    for (const work of block.works) {
      if (standing(work) && work.work.title.includes(needle)) {
        hits.push({ block, at: -1, work });
      }
    }
  }
  if (hits.length !== 1) {
    throw new DraftError(
      `“${needle}” appears ${hits.length} times in the letter by then; it must appear once.`,
    );
  }
  return hits[0];
}

/**
 * The index of the standing piece that starts at `at` (counted in the
 * standing text), splitting a piece there if need be. The first half keeps
 * the piece itself, so references to it hold.
 */
function boundary(p: Paragraph, at: number): number {
  let pos = 0;
  for (let i = 0; i < p.pieces.length; i++) {
    const piece = p.pieces[i];
    if (!standing(piece)) continue;
    if (pos === at) return i;
    const end = pos + piece.text.length;
    if (at < end) {
      const rest = { ...piece, text: piece.text.slice(at - pos) };
      piece.text = piece.text.slice(0, at - pos);
      piece.then = false;
      if (!whole(piece.text) || !whole(rest.text)) {
        throw new DraftError(
          `a change cuts the link in “${piece.text}${rest.text}”.`,
        );
      }
      p.pieces.splice(i + 1, 0, rest);
      return i + 1;
    }
    pos = end;
  }
  return p.pieces.length;
}

function apply(blocks: Block[], change: Change, now: Moment) {
  if ('work' in change) {
    const list = blocks.find((block) => block.kind === 'list');
    if (!list) throw new DraftError('a work comes before the list it goes in.');
    list.works.unshift({ work: change.work, from: now });
    return;
  }
  if ('paragraph' in change || 'list' in change) {
    const { block } = find(blocks, change.after);
    blocks.splice(
      blocks.indexOf(block) + 1,
      0,
      'paragraph' in change
        ? paragraph(change.paragraph, now)
        : { kind: 'list', from: now, intro: change.list, works: [] },
    );
    return;
  }
  const needle = 'cut' in change ? change.cut : change.after;
  const hit = find(blocks, needle);
  if (hit.work) {
    if (!('cut' in change) || change.write || hit.work.work.title !== needle) {
      throw new DraftError(
        `a selected work is only ever cut, by its whole title (“${needle}”).`,
      );
    }
    hit.work.until = now;
    return;
  }
  if (hit.block.kind !== 'p') {
    throw new DraftError(`the list’s title doesn’t change (“${needle}”).`);
  }
  const p = hit.block;
  const write = 'write' in change ? change.write : undefined;
  if ('after' in change) {
    p.pieces.splice(boundary(p, hit.at + needle.length), 0, {
      text: change.write,
      from: now,
    });
    return;
  }
  let start = hit.at;
  const end = hit.at + needle.length;
  // Struck with nothing written over: take one of the spaces around it too.
  const words = text(p);
  if (!write && words[start - 1] === ' ' && words[end] === ' ') start -= 1;
  const first = p.pieces[boundary(p, start)];
  const after = boundary(p, end);
  const struck = p.pieces
    .slice(p.pieces.indexOf(first), after)
    .filter(standing);
  for (const piece of struck) piece.until = now;
  if (write) {
    if (!/^\s/.test(write)) struck[struck.length - 1].then = true;
    p.pieces.splice(after, 0, { text: write, from: now });
  }
}

const squash = (words: string) => words.replace(/\s+/g, ' ').trim();
const works = (list: SelectedWork[]) =>
  list
    .map(({ title, href, venue }) => `${title} | ${href} | ${venue}`)
    .join('\n');

/** Replays every change, and checks the letter ends as it reads today. */
export function replay(): Block[] {
  const ids = new Set(MILESTONES.map((m) => m.id));
  for (const id of Object.keys(DRAFTS)) {
    if (!ids.has(id)) throw new DraftError(`“${id}” isn’t a milestone id.`);
  }
  const blocks: Block[] = [
    paragraph(LETTER_START.lead, FRAME.lead, true),
    ...LETTER_START.letter.map((words) => paragraph(words, FRAME.letter)),
  ];
  MILESTONES.forEach((m, beat) => {
    (DRAFTS[m.id]?.changes ?? []).forEach((change, step) => {
      apply(blocks, change, { beat, step });
    });
  });

  const got = blocks.map((block) =>
    block.kind === 'p'
      ? squash(text(block))
      : `${block.intro}\n${works(block.works.filter(standing).map((w) => w.work))}`,
  );
  const want = [LEAD, ...LETTER].map((block) =>
    typeof block === 'string'
      ? squash(block)
      : `${block.intro}\n${works(block.works)}`,
  );
  got.forEach((block, i) => {
    if (block !== want[i]) {
      throw new DraftError(
        `the changes end on a letter that doesn’t match LEAD and LETTER.\nParagraph ${i + 1} ends as:\n  ${block}\nbut reads today:\n  ${want[i] ?? '(nothing)'}`,
      );
    }
  });
  if (got.length !== want.length) {
    throw new DraftError(
      `the changes end with ${got.length} paragraphs; the letter has ${want.length}.`,
    );
  }
  // The reel folds into the usual letter right after the last beat, so
  // nothing written then can stay struck on screen.
  for (const block of blocks) {
    const pieces = block.kind === 'p' ? block.pieces : block.works;
    for (const piece of pieces) {
      const words = 'text' in piece ? piece.text.trim() : piece.work.title;
      if (piece.until?.beat === LAST && words.length > 1) {
        throw new DraftError(
          `the last beat strikes “${words}”; it can only write.`,
        );
      }
    }
  }
  return blocks;
}

const same = (a: Moment, b: Moment) => a.beat === b.beat && a.step === b.step;
/** A moment as the page carries it: data-from="beat.step". */
export const when = (name: string, m?: Moment) =>
  m ? ` data-${name}="${m.beat}.${m.step}"` : '';

function piece(p: Piece, parent: Moment): string {
  const from = same(p.from, parent) ? undefined : p.from;
  if (!from && !p.until) return inline(p.text);
  let words = p.text;
  let before = '';
  let after = '';
  // Spaces around struck words stay outside the line through them.
  if (p.until) {
    before = /^\s*/.exec(words)?.[0] ?? '';
    after = /\s*$/.exec(words)?.[0] ?? '';
    words = words.trim();
  }
  const classes = [
    'rev',
    p.then ? 'rev-then' : '',
    // A lone full stop just goes; it isn't struck through.
    p.until && words.length <= 1 ? 'rev-quiet' : '',
  ].filter(Boolean);
  return `${before}<span class="${classes.join(' ')}"${when('from', from)}${when('until', p.until)}>${inline(words)}</span>${after}`;
}

function render(block: Block): string {
  if (block.kind === 'p') {
    const classes = [block.lead ? 'lead' : '', 'rev'].filter(Boolean);
    const cls = classes.length ? ` class="${classes.join(' ')}"` : '';
    return `<p${cls}${when('from', block.from)}>${block.pieces.map((p) => piece(p, block.from)).join('')}</p>`;
  }
  const items = block.works
    .map((w) => {
      const from = same(w.from, block.from) ? undefined : w.from;
      const rev = from || w.until ? ' class="rev"' : '';
      return `<li${rev}${when('from', from)}${when('until', w.until)}><a href="${esc(w.work.href)}">${esc(w.work.title)}</a><span class="venue">${esc(w.work.venue)}</span></li>`;
    })
    .join('');
  const rev = ` rev"${when('from', block.from)}`;
  return `<p class="work-intro${rev}>${esc(block.intro)}</p><ul class="selected-work${rev}>${items}</ul>`;
}

/**
 * The letter's paragraphs with every version in them. Without the reel,
 * CSS hides whatever was struck along the way, so it reads as LETTER does.
 */
export const draftLetter = () => replay().map(render).join('');

const MONTHS: Record<string, string> = {
  Jan: 'January',
  Feb: 'February',
  Mar: 'March',
  Apr: 'April',
  May: 'May',
  Jun: 'June',
  Jul: 'July',
  Aug: 'August',
  Sep: 'September',
  Oct: 'October',
  Nov: 'November',
  Dec: 'December',
};

/**
 * The line under the signature at each beat, starting before the first:
 * "Written in Baltimore, MD, May 2025". The last beat's is `today`, the
 * line the page always ends on.
 */
export function datelines(today: string): string[] {
  let place = LETTER_START.place;
  const month = (label: string) => {
    const [name, year] = label.split(' ');
    return MONTHS[name] && year ? `${MONTHS[name]} ${year}` : label;
  };
  const lines = [`Written in ${place}, ${month(MILESTONES[0].label)}`];
  MILESTONES.forEach((m, i) => {
    place = DRAFTS[m.id]?.place ?? place;
    lines.push(i === LAST ? today : `Written in ${place}, ${month(m.label)}`);
  });
  return lines;
}
