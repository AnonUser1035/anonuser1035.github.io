/**
 * Dev-only mockups of a second lead on the rhythm strip, served by
 * `npm run dev` at /mock/. Production builds never include them.
 *
 * The second lead is aVR: it watches the same heart from the opposite side,
 * so every beat prints upside down. The mocks redraw the real strip in aVR
 * and give each moment a second line, the view from the other side.
 *
 *   A  Switch the lead: click "II"; the printout tears off and the next one
 *      prints in aVR, with aVR's captions. Click "aVR" to go back.
 *   B  Two leads: click "II"; the next printout carries both channels, and
 *      each caption reads both lines.
 *   C  On hold: nothing on the strip changes; holding a beat adds its aVR
 *      line under the caption.
 *
 * The aVR lines are drafts written from the letter, the strip and the talks
 * list, for Ryan to rewrite.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MILESTONES, NAME } from '../data/content.ts';
import {
  BASELINE_MM,
  beats,
  noise,
  R_MARKER_Y,
  STRIP_WIDTH_MM,
  sampleTrace,
  TRACE_END,
  toX,
  toY,
  voltage,
} from '../lib/ecg.ts';
import { styles } from '../render/assets.ts';
import { document, esc, inline } from '../render/html.ts';
import { home } from '../render/pages.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(join(HERE, name), 'utf8');

/** One draft per milestone, oldest first. Ryan's to rewrite. */
export const SECOND_LEAD: Record<string, string> = {
  'first-research':
    'Still in Dallas. Neuromodulation turned out to be the thread through what came next.',
  hopkins: 'From Dallas to Baltimore.',
  'thakor-lab':
    'The question I’m still on: can focused ultrasound steady blood pressure after a spinal cord injury?',
  rugby: 'Three of these teammates became my co-founders.',
  'iranian-cultural-society':
    'I’m Iranian American. I also volunteer at Gandomak, a Farsi language school.',
  'neuro-safety-systems':
    'Started with three rugby teammates and one question: can a headband tell when a driver is fading?',
  pura: 'My first poster: near-infrared spectroscopy in blood pressure control.',
  arbutus: 'The patients here are why I’m applying to medical school.',
  'scientific-reports':
    'One of eighteen authors, on the lab’s ultrasound work.',
  'cho-lab':
    'Postoperative delirium: another way of reading the brain before something goes wrong.',
  'best-poster': 'The same poster, twice. The second time, it won.',
  auris: 'Reading autonomic tone while the spinal cord is being stimulated.',
  'nature-bme':
    'A controller that doses norepinephrine to hold blood flow steady after spinal cord injury.',
  'fighting-sleep': 'Fatigue, minute by minute, from a dry-electrode headband.',
  now: 'The thesis, the company and the ambulance, all at once.',
};

/** aVR is roughly lead II turned over and a little smaller. */
const AVR_GAIN = -0.6;
/** Where aVR's baseline sits when it prints alone, so its deep QRS clears the years. */
const AVR_BASELINE = 14;
/** The two-channel paper: lead II as now, aVR below it. */
const TWO_HEIGHT = 50;
const TWO_BASELINE = 35;

const R_MM = BASELINE_MM - R_MARKER_Y; // lead II's R wave, mm above baseline
const NOISE_START = 0.45; // ecg.ts: no beats or noise before this

/** The real strip in aVR: the same beats and noise, the beats inverted. */
function avrTrace(baseline: number) {
  const strip = beats(MILESTONES.length);
  const at = (t: number, v: number) =>
    t < NOISE_START
      ? v // the calibration pulse is the machine's own 1 mV, in every lead
      : AVR_GAIN * (v - noise(t, strip)) + noise(t, strip);
  const shift = baseline - BASELINE_MM;
  const points = sampleTrace(strip, { noisy: true }).map(
    ([t, v]) => [toX(t), toY(at(t, v)) + shift] as const,
  );
  const d = points
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join('');
  const end = voltage(TRACE_END, strip) + noise(TRACE_END, strip);
  return {
    d,
    penY: toY(at(TRACE_END, end)) + shift,
    // The dot marks the beat at its QRS, the deepest point in aVR.
    markerY: baseline - AVR_GAIN * R_MM,
    baseline,
  };
}

function grid(height: number) {
  let minor = '';
  let major = '';
  for (let x = 0; x <= STRIP_WIDTH_MM; x += 1) {
    const line = `M${x} 0V${height}`;
    if (x % 5 === 0) major += line;
    else minor += line;
  }
  for (let y = 0; y <= height; y += 1) {
    const line = `M0 ${y}H${STRIP_WIDTH_MM}`;
    if (y % 5 === 0) major += line;
    else minor += line;
  }
  return { minor, major };
}

const label = (i: number) =>
  `<span class="caption-label">${esc(MILESTONES[i].label)}.</span> `;
const second = (id: string) =>
  `<span class="caption-second"><span class="caption-lead">aVR</span> <span class="caption-text">${inline(SECOND_LEAD[id] ?? '')}</span></span>`;

const VARIANTS = {
  a: {
    name: 'Switch the lead',
    try: 'Click “II” at the strip’s top left. Click “aVR” to go back.',
    about:
      'The printout tears off and the next one prints in aVR: every beat upside down, every caption the other side of that moment. Lead II stays the record; aVR is a mode you find.',
  },
  b: {
    name: 'Two leads',
    try: 'Click “II” at the strip’s top left. Click it again to go back.',
    about:
      'The next printout carries both channels, like a monitor’s two-channel strip, and every caption reads both lines. The strip grows taller, so the letter moves down once, when you ask for it.',
  },
  c: {
    name: 'On hold',
    try: 'Click any beat to hold it.',
    about:
      'Nothing on the strip changes. Hover reads lead II as now; once a beat is held, its aVR line appears under the caption. The quietest version, but it reserves a line of space under the caption even at rest.',
  },
} as const;
type Variant = keyof typeof VARIANTS;

const RELOAD = "new EventSource('/__reload').onmessage=()=>location.reload();";

export function mockPages(now: Date, homeScript: string) {
  const css = styles(['tokens', 'base', 'strip', 'page', 'marks', 'fidgets']);
  const mockCss = read('second-lead.css');
  const mockJs = read('second-lead.js');
  const config = (variant: Variant) => ({
    variant,
    one: avrTrace(AVR_BASELINE),
    two: {
      ...avrTrace(TWO_BASELINE),
      height: TWO_HEIGHT,
      grid: grid(TWO_HEIGHT),
    },
    captions: MILESTONES.map(
      (m, i) =>
        `${label(i)}<span class="caption-text">${inline(SECOND_LEAD[m.id] ?? '')}</span>`,
    ),
    plainCaptions: MILESTONES.map(
      (m) => `${m.label}: ${SECOND_LEAD[m.id] ?? ''}`,
    ),
    second: MILESTONES.map((m) => second(m.id)),
  });
  const bar = (variant: Variant) => {
    const v = VARIANTS[variant];
    return `<nav class="mock-bar"><strong>Mock ${variant.toUpperCase()}: ${esc(v.name)}.</strong> ${esc(v.try)} <a href="/mock/">All mocks</a></nav>`;
  };
  const page = (variant: Variant) =>
    document({
      meta: {
        title: `Mock ${variant.toUpperCase()}`,
        description: 'Dev-only mockup.',
        noindex: true,
      },
      body:
        `<div class="mock mock--${variant}">${home(now, { reel: false })}</div>` +
        bar(variant) +
        `<script type="application/json" id="mock-config">${JSON.stringify(config(variant)).replace(/</g, '\\u003c')}</script>`,
      css: css + mockCss,
      script: `${homeScript}\n${mockJs}\n${RELOAD}`,
    });

  const drafts = MILESTONES.map(
    (m) =>
      `<tr><td class="mock-date">${esc(m.label)}</td><td>${inline(m.text)}</td><td>${inline(SECOND_LEAD[m.id] ?? '')}</td></tr>`,
  ).join('');
  const index = document({
    meta: {
      title: 'Second lead mocks',
      description: 'Dev-only mockups.',
      noindex: true,
    },
    body:
      '<main class="page page--papers mock-index"><div class="column">' +
      `<p class="name"><a href="/">${esc(NAME)}</a></p>` +
      '<h1 class="paper-group-name">A second lead: three mockups</h1>' +
      '<p>Lead II is the record. A second lead watches the same beats from another angle. These use aVR, which looks at the heart from the opposite side, so on a normal ECG every wave prints upside down. Clinicians call it the forgotten lead. Here it carries the side of each moment a CV leaves out.</p>' +
      '<ul class="paper-list">' +
      (Object.keys(VARIANTS) as Variant[])
        .map((key) => {
          const v = VARIANTS[key];
          return `<li class="paper"><p class="paper-title"><a href="/mock/${key}/">Mock ${key.toUpperCase()}: ${esc(v.name)}</a></p><p class="paper-venue">${esc(v.about)}</p><p class="paper-authors">${esc(v.try)}</p></li>`;
        })
        .join('') +
      '</ul>' +
      '<h2 class="paper-group-name mock-drafts-title">The aVR lines</h2>' +
      '<p class="talks-note">Drafts I wrote from the letter, the strip and the talks list, to show the voice. Every one is yours to rewrite. The two I’m least sure of: “Neuromodulation turned out to be the thread” and “The patients here are why I’m applying to medical school.”</p>' +
      '</div>' +
      `<div class="column mock-table-wrap"><table class="mock-drafts"><thead><tr><th></th><th>Lead II</th><th>aVR</th></tr></thead><tbody>${drafts}</tbody></table></div>` +
      '</main>',
    css: styles(['tokens', 'base', 'page']) + mockCss,
    script: RELOAD,
  });

  return {
    'mock/index.html': index,
    'mock/a/index.html': page('a'),
    'mock/b/index.html': page('b'),
    'mock/c/index.html': page('c'),
  };
}
