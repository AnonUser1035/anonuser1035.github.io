import { describe, expect, it } from 'vitest';

import { MILESTONES } from '../../data/content.ts';
import {
  beats,
  buildIntro,
  buildStrip,
  leadIn,
  noise,
  R_MARKER_Y,
  rrIntervals,
  type Sample,
  sampleTrace,
  TRACE_END,
  toX,
  toY,
  tracePath,
  voltage,
} from '../ecg.ts';

const LISTED_R_PEAKS = [
  0.85, 1.916, 2.947, 3.917, 4.799, 5.577, 6.267, 6.896, 7.49, 8.066, 8.634,
  9.198,
];

const strip = beats(12);
const samples = sampleTrace(strip);

/** Threshold for leaving the isoelectric line, as a reader would by eye. */
const THRESHOLD_MV = 0.01;

function inWindow(from: number, to: number, s = samples): Sample[] {
  return s.filter(([t]) => t >= from && t <= to);
}

function firstAbove(from: number, to: number, s = samples): number {
  const hit = inWindow(from, to, s).find(([, v]) => Math.abs(v) > THRESHOLD_MV);
  if (!hit) throw new Error(`No deflection between ${from} and ${to}`);
  return hit[0];
}

function lastAbove(from: number, to: number, s = samples): number {
  const hit = inWindow(from, to, s)
    .reverse()
    .find(([, v]) => Math.abs(v) > THRESHOLD_MV);
  if (!hit) throw new Error(`No deflection between ${from} and ${to}`);
  return hit[0];
}

/** Measure each beat from the sampled trace alone. */
function measure(s = samples) {
  const peaks = s.filter(
    ([t, v], k) => v > 0.5 && t > 0 && v >= s[k - 1][1] && v > s[k + 1][1],
  );

  return peaks.map(([r, rMv], i) => {
    const prevR = peaks[i - 1]?.[0];
    const nextR = peaks[i + 1]?.[0];
    const rr = prevR === undefined ? peaks[1][0] - r : r - prevR;

    const pOnset = firstAbove(r - 0.3, r - 0.08, s);
    const qrsOnset = firstAbove(r - 0.08, r, s);
    const qrsOffset = lastAbove(r, r + 0.08, s);
    const tEnd = lastAbove(r + 0.08, nextR ? nextR - 0.3 : TRACE_END, s);
    const sMv = Math.min(...inWindow(r, r + 0.05, s).map(([, v]) => v));

    const qt = tEnd - qrsOnset;
    return {
      r,
      rMv,
      sMv,
      rate: 60 / rr,
      pr: pOnset === undefined ? 0 : qrsOnset - pOnset,
      qrs: qrsOffset - qrsOnset,
      qtc: qt / Math.sqrt(rr),
      tEnd,
    };
  });
}

const measured = measure();

describe('rhythm', () => {
  it('has 12 R peaks at the listed times, within 1 ms', () => {
    expect(measured).toHaveLength(12);
    measured.forEach(({ r }, i) => {
      expect(Math.abs(r - LISTED_R_PEAKS[i])).toBeLessThan(0.001);
    });
  });

  it('accelerates from 56 to 106 bpm', () => {
    const rates = rrIntervals(12).map((rr) => 60 / rr);
    expect(rates[0]).toBeCloseTo(56.3, 1);
    expect(rates[rates.length - 1]).toBeCloseTo(106.5, 1);
    for (let k = 1; k < rates.length; k += 1) {
      expect(rates[k]).toBeGreaterThan(rates[k - 1]);
    }
  });

  it('ends every T wave before the trace stops', () => {
    expect(measured[11].tEnd).toBeLessThan(TRACE_END);
    expect(strip[11].tEnd).toBeLessThan(TRACE_END);
  });

  it('keeps other milestone counts inside the 10-second strip and rate limits', () => {
    for (const count of [10, 11, 13, 14]) {
      const rates = rrIntervals(count).map((rr) => 60 / rr);
      expect(Math.min(...rates)).toBeGreaterThanOrEqual(50);
      expect(Math.max(...rates)).toBeLessThanOrEqual(110);
      const other = beats(count);
      expect(other[count - 1].r).toBeCloseTo(LISTED_R_PEAKS[11], 3);
      expect(other[count - 1].tEnd).toBeLessThan(TRACE_END);
    }
    expect(() => rrIntervals(30)).toThrow();
  });
});

type Measured = ReturnType<typeof measure>[number];

function expectClinicalRanges(m: Measured) {
  expect(m.pr).toBeGreaterThanOrEqual(0.15);
  expect(m.pr).toBeLessThanOrEqual(0.165);
  expect(m.qrs).toBeGreaterThanOrEqual(0.075);
  expect(m.qrs).toBeLessThanOrEqual(0.085);
  expect(m.qtc).toBeGreaterThanOrEqual(0.37);
  expect(m.qtc).toBeLessThanOrEqual(0.385);
  expect(m.rMv).toBeCloseTo(1.3, 2);
  expect(m.sMv).toBeCloseTo(-0.21, 2);
}

describe(`the site's strip (${MILESTONES.length} milestones)`, () => {
  const siteStrip = beats(MILESTONES.length);
  const siteMeasured = measure(sampleTrace(siteStrip));

  it('draws one R peak per milestone, between 50 and 110 bpm', () => {
    expect(siteMeasured).toHaveLength(MILESTONES.length);
    for (const { rate } of siteMeasured) {
      expect(rate).toBeGreaterThanOrEqual(50);
      expect(rate).toBeLessThanOrEqual(110);
    }
    expect(siteStrip.at(-1)?.tEnd).toBeLessThan(TRACE_END);
  });

  it.each(
    siteMeasured.map((m, i) => [i + 1, m]),
  )('beat %i reads as normal sinus', (_, m) => expectClinicalRanges(m));
});

describe('waveform measurements', () => {
  it.each(measured.map((m, i) => [i + 1, m]))('beat %i', (_, m) => {
    expect(m.pr).toBeGreaterThanOrEqual(0.15);
    expect(m.pr).toBeLessThanOrEqual(0.165);
    expect(m.qrs).toBeGreaterThanOrEqual(0.075);
    expect(m.qrs).toBeLessThanOrEqual(0.085);
    expect(m.qtc).toBeGreaterThanOrEqual(0.37);
    expect(m.qtc).toBeLessThanOrEqual(0.385);
    expect(m.rMv).toBeCloseTo(1.3, 2);
    expect(m.sMv).toBeCloseTo(-0.21, 2);
  });

  it('holds the baseline at exactly 0 mV in PR, ST and TP segments', () => {
    strip.forEach((beat, i) => {
      const segments = [
        [beat.pStart - 0.04, beat.pStart - 0.001], // TP before P
        [beat.r - 0.1, beat.r - 0.07], // PR
        [beat.r + 0.075, beat.r + 0.09], // ST
      ];
      if (i === 0) segments[0] = [leadIn(strip)[2].tEnd, beat.pStart - 0.001];
      for (const [from, to] of segments) {
        for (const [, v] of inWindow(from, to)) expect(v).toBe(0);
      }
    });
  });
});

describe('lead-in', () => {
  /** Where a relative path ends, and where it starts. */
  const ends = (d: string) => {
    const n = d.match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number) ?? [];
    let [x, y] = n;
    const start = [x, y];
    for (let k = 2; k + 1 < n.length; k += 2) {
      x += n[k];
      y += n[k + 1];
    }
    return { start, end: [x, y] };
  };

  it.each([
    12,
    MILESTONES.length,
  ])('runs the rhythm back three beats before the strip, none on it (%i beats)', (count) => {
    const site = beats(count);
    const lead = leadIn(site);
    expect(lead).toHaveLength(3);
    const peaks = [...lead, site[0], site[1]].map((beat) => beat.r);
    const rr = peaks.slice(1).map((r, k) => r - peaks[k]);
    // The curve keeps speeding up into the strip, from about 57 bpm.
    for (let k = 1; k < rr.length; k += 1)
      expect(rr[k]).toBeLessThan(rr[k - 1]);
    expect(60 / rr[0]).toBeGreaterThan(50);
    expect(60 / rr[0]).toBeLessThan(70);
    // Its last R peak is out of frame, but its T wave is on the strip.
    expect(lead[2].r).toBeLessThan(0);
    expect(lead[2].tEnd).toBeGreaterThan(0);
    expect(lead[2].tEnd).toBeLessThan(site[0].pStart);
  });

  it('opens the strip on the last lead-in beat’s T wave, then holds 0 mV', () => {
    const [last] = leadIn(strip).slice(-1);
    const t = inWindow(0, last.tEnd).map(([, v]) => v);
    expect(Math.max(...t)).toBeGreaterThan(0.1);
    for (const [, v] of inWindow(last.tEnd, strip[0].pStart - 0.001)) {
      expect(v).toBe(0);
    }
  });

  it('meets the strip’s trace where the strip starts, as one signal', () => {
    const count = MILESTONES.length;
    const intro = ends(buildIntro(count).trace);
    const drawn = ends(tracePath(beats(count)));
    expect(intro.end[0]).toBeCloseTo(0, 3);
    expect(drawn.start[0]).toBe(0);
    expect(intro.end[1]).toBeCloseTo(drawn.start[1], 2);
    expect(drawn.start[1]).toBeCloseTo(toY(voltage(0, beats(count))), 3);
    expect(buildIntro(count).peaks).toEqual(
      leadIn(beats(count)).map((beat) => toX(beat.r)),
    );
  });
});

describe('strip geometry', () => {
  const geometry = buildStrip(12);

  it('puts the marker exactly on each R peak', () => {
    geometry.beats.forEach((beat, i) => {
      expect(beat.x).toBeCloseTo(toX(strip[i].r), 6);
    });
    expect(R_MARKER_Y).toBe(7);
  });

  it('tiles the strip with contiguous hit areas ending at the pen', () => {
    const [first] = geometry.beats;
    expect(first.hitStart).toBeCloseTo(toX(strip[0].pStart - 0.1), 6);
    for (let k = 1; k < geometry.beats.length; k += 1) {
      const prev = strip[k - 1];
      const beat = strip[k];
      expect(geometry.beats[k].hitStart).toBe(geometry.beats[k - 1].hitEnd);
      expect(geometry.beats[k].hitStart).toBeCloseTo(
        toX((prev.tEnd + beat.pStart) / 2),
        6,
      );
    }
    expect(geometry.beats[11].hitEnd).toBeCloseTo(geometry.pen.x, 6);
    expect(geometry.pen.x).toBeCloseTo(toX(TRACE_END), 6);
    expect(Math.abs(geometry.pen.y - 20)).toBeLessThanOrEqual(0.3);
  });

  it('keeps the path compact enough to inline', () => {
    expect(geometry.trace.length).toBeLessThan(30000);
  });
});

describe('recording noise', () => {
  const site = beats(MILESTONES.length);
  const grid = Array.from({ length: 9547 }, (_, k) => k / 1000);

  it('stays faint: at most 0.03 mV (0.3 mm on paper)', () => {
    const peak = Math.max(...grid.map((t) => Math.abs(noise(t, site))));
    expect(peak).toBeGreaterThan(0.01);
    expect(peak).toBeLessThanOrEqual(0.03);
  });

  it('fades in from where the strip starts, and leaves every QRS untouched', () => {
    expect(noise(0, site)).toBe(0);
    expect(Math.abs(noise(0.02, site))).toBeLessThan(0.002);
    for (const { r } of site) {
      for (let k = -70; k <= 70; k += 1) {
        expect(Math.abs(noise(r + k * 0.0005, site))).toBeLessThan(1e-12);
      }
    }
  });

  it('is the same on every build', () => {
    expect(buildStrip(MILESTONES.length).trace).toBe(
      buildStrip(MILESTONES.length).trace,
    );
  });

  it('keeps the drawn R peaks exactly where the marker sits', () => {
    const drawn = sampleTrace(site, { noisy: true });
    for (const { r } of site) {
      const [, v] = drawn.find(([t]) => Math.abs(t - r) < 1e-9) ?? [0, 0];
      expect(v).toBeCloseTo(1.3, 2);
    }
  });
});
