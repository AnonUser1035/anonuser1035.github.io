## Context

The homepage strip is 250 mm by 30 mm, with the baseline 20 mm from the top, R peaks reaching 7 mm from the top, and beats 14 to 20 mm apart (the first gaps are wider; from beat 7 on they are about 14 mm, so the T wave nearly meets the next P wave and the free paper is above the trace and below the baseline). On a 1280 px desktop that is about 5 px/mm; a 390 px phone shows the strip about 900 px wide, 3.6 px/mm. A 6 mm doodle is therefore 20 to 30 px on screen. Everything below is judged at that scale.

`marks.js` already has the hand: `GLYPHS` (letter-pair strokes), `write` (jitter, slant, flicks), `stroke` (smooth runs, corners at repeated points), `shake`, `draw` (bowed straight lines, unsteady points), `loop`, `hand()` (size, slant, speed, width), the wet/dry classes, stroke-by-stroke animation, the 40-note cap and `misfit` placement scoring against the trace, printed labels and other notes. The doodles reuse all of it.

The sketch sheet (`sheet.html`) runs the real functions lifted from `marks.js`, so what is approved is what ships.

## Goals / Non-Goals

**Goals**

- Doodles that look like something a person would draw in pen on a real ECG printout: single stroke, varied, a little messy, never clip-art, nothing that animates by itself or calls attention. Slightly obvious, but you would not find them all without looking.
- Every doodle says something about Ryan. Nothing private, political, crude or solemn; med-school interviewers and PIs will read the site.
- Lightweight: no dependencies, compact data.

**Non-Goals**

- No new UI, label or hint. The clicks already exist; the pen marks are still found by clicking.
- No change to the strip geometry, the caption model, or the tear-off.

## Decisions

### The doodles (data lives in letter pairs)

One line per beat, in click order. Anchors are the beat's R tip, P or T peak, or the next beat's R tip.

| # | Beat | Doodles |
|---|------|---------|
| 1 | Jun 2022, first research jobs | 1. lone star (Dallas) left of the peak; 2. three streamlines with arrowheads curving over the peak (thermo-fluids) |
| 2 | Aug 2023, Hopkins | 1. a jay (crest, tail) perched on the R tip; 2. a brain, top view, beside the peak |
| 3 | Aug 2024, Thakor Lab | 1. three converging arcs and a dot at the R tip (focused ultrasound); 2. "bp" with a down arrow |
| 4 | Sep 2024, rugby | 1. a ball kicked from the T wave's top in a dotted arc, landing on the next R tip; 2. a stick runner with the ball under one arm and speed lines (the wing) |
| 5 | Dec 2024, Iranian Cultural Society | 1. a boteh (paisley) growing from the P wave, with a ring and dots; 2. "merci mersi" |
| 6 | May 2025, Neuro Safety Systems | 1. a heavy-lidded eye with a drooping brow over the P wave; 2. a yawning face (closed eyes, "o") |
| 7 | Jun 2025, PURA poster | 1. a paper plane at the end of a dashed trail that climbs over the peak; 2. a poster on an easel with title and chart lines |
| 8 | Nov 2025, EMT | 1. an ambulance riding below the baseline; 2. a Star of Life (asterisk with a staff) |
| 9 | Nov 2025, Scientific Reports | 1. "p<.05*" beside the T wave; 2. "et al." (a co-author's note) |
| 10 | Feb 2026, Cho Lab | 1. an ear with an inner spiral and a little signal entering it |
| 11 | Apr 2026, DMD paper, Best Poster | 1. a scalloped rosette with a "1" and two ribbon tails |
| 12 | Jul 2026, J Med Devices | 1. a wrist wearable with a heartbeat on its face (AURIS); 2. "R2: clarify" with a long arrow down to the T wave |
| 13 | Oct 2026, Nature Biomed Eng | 1. a blood drop inside a circular arrow (closed loop); 2. a gauge with a needle |
| 14 | Nov 2026, "Fighting Sleep" | 1. a tiny car riding the T wave's top with "z z"; 2. a swerve that straightens into an arrow |
| 15 | Now, medical school | 1. a stethoscope draped over the R tip, tubing hanging either side (ear tips left, chestpiece right); 2. "Rx" |

Considered and dropped: a streamline circle around the peak (read as a cup), a neuron (read as a stick figure), wings on the peak (read as a bat), a head with a headband (read as a car), a loop circling the peak for "closed loop" (read as a tree), a spine with a bolt (read as noise), a headband on beat 6. Off limits: private jokes, politics, anything crude or solemn.

### Encoding

A doodle is a few strokes written as letter pairs on a 25 by 25 grid, like `GLYPHS`: `[anchor, dx, dy, u, "strokes", ...words]`, where `u` is the mm per grid cell (0.2 to 0.8, chosen per doodle to fit), `(dx, dy)` is the grid's center from the anchor, strokes are separated by spaces, a repeated point is a corner, and a leading `.` or `:` makes a dotted or dashed stroke (one dot or dash at each point). Words are `[text, x, y, scale, align]` written with `write()`. A doodle can be several parts at their own scale (`['*', part, part]`), which the rugby kick needs (a long arc and a small ball). The rosette is a short function: it calls the existing `loop(..., 'scallop')`.

Every click re-draws the doodle with fresh variation: the hand (`hand()`), the grid scale (plus or minus 5 percent), a small tilt (plus or minus 0.06 rad), unsteady points, bowed straight lines. The same doodle never comes out identically twice.

New glyphs (all single stroke, same style): `e r c i a l f y z o u x t`, `:`, `<`, `*`, `?`. The existing digits, `. p m s b` and `R` are reused; `H P Q S T / ≈` and several digits are only needed by the clinical marks and can be dropped with them.

Doodles draw on the trace itself and are allowed to touch it. Text is placed by the existing `misfit` score (text must keep off the trace, printed labels and other notes), so a doodle is tried at a few small offsets and the best fit is drawn.

### Click behavior

- The held beat has a counter `k` (the number of doodles already on the paper for that beat). Click `k` draws doodle `k`. When `k` reaches the beat's count, each click draws a scribble.
- Click position no longer chooses what is drawn (the sequence is fixed). It still nudges placement: for scribbles and for the aside, the side of the beat that was clicked is the preferred free area.
- The order is the beat's: the milestone's most telling doodle first, the supporting one second, so a reader who clicks once sees the best one.

### Ink and lifecycle (unchanged)

Crimson while wet (the held beat's fresh doodles), dry to `--color-pen` when another beat or nothing is held; written stroke by stroke at the hand's pace, then whole under reduced motion; hidden from screen readers (`aria-hidden` on the SVG already covers it); stay until the tear-off, then leave with the torn sheet.

### Scribbles

- **Option A, idle pen (recommended).** Five kinds, all drawn with `draw()`: a row of cursive loops, a spiral, cross-hatching in a patch, a zigzag, and "going over the wave again" (the pen re-tracing the beat a fraction of a mm off the real trace, sampled from the drawn trace path). Each lands in free paper beside the beat, chosen by `misfit`. Retiring the clinical marks removes about 464 lines of `marks.js` (the `boxed`, `parens`, `ring`, `asterisk`, `bracket`, `ticks`, `jot`, `circled`, `named`, `measured` helpers, the `KINDS` table, `FAMILIES`, `part`, the click-position logic) and about 2.8 KB gzipped, which makes the page lighter. It also removes the numbers that clinicians could check, so `AGENTS.md` loses the "every number is measured" promise.
- **Option B, clinical marks.** Falling back to today's annotations. Cheaper to build, keeps the clinical flavor, but keeps the 2.8 KB and the "not fun" register for every click after the doodles.

### Rare asides

Any beat can, about 1 click in 12, draw an aside instead of its next doodle, without using the doodle up: "lupus?" struck through (House MD), or "p<.05*". Not on the first click of a beat, so the first thing anyone sees is the beat's own doodle.

### Tests

`marks.test.ts` today checks clinical numbers (PR .16, QRS .08, QT by beat, 76 to 107 bpm) against the waveform. Those go with option A. In their place (seeded, as now):

- every beat has at least 1 and at most 3 doodles, in a fixed order
- the n-th click on a beat draws doodle n; clicks after the last draw scribbles; the beat counter is per beat
- each doodle's strokes stay on the paper and clear of the printed labels (the existing `misfit` bounds)
- wet while held, dry after another hold, leave with the tear-off, the 40-note cap, hidden from screen readers, reduced motion draws whole
- no doodle text contains a digit or word outside an allowlist (`bp`, `merci mersi`, `p<.05*`, `et al.`, `R2: clarify`, `Rx`, `z`, `lupus?`, `1`), so nothing private slips in
- data decode: every doodle's letters are inside `a` to `y`, every `*` word has a glyph

If option B is chosen the clinical tests stay as they are and these are added.

### Size

From a minified build: `marks.js` is 22.2 KB minified, 7.7 KB gzipped. Added for option A or B: doodle data about 2.2 KB (1.2 KB gzipped), the doodle runtime, scribbles, asides and glyphs about 4.5 KB; together about 6.7 KB minified, about +2.9 KB gzipped on top of the current script. Retiring the clinical marks removes 9.5 KB minified, 2.8 KB gzipped, so option A nets about +0.15 KB gzipped (plus the clinical-only glyphs, perhaps another 0.15 KB, back out). The homepage is 23.8 KB gzipped now: about 26.7 KB with option B, about 24.0 KB with option A. `marks.css` is unchanged.

## Open questions (recommended defaults, for Ryan)

1. **Fixed order or shuffled?** Recommend fixed: the best doodle first and a predictable second, so a reader's first click never lands on the weaker one, and tests are simple. Shuffling would add replay value for the few readers who tear off and start again; not worth the weaker first impression.
2. **Does the click position still matter?** Recommend no for what is drawn; it only picks the side for scribbles and asides. Choosing a doodle by part of the beat would mean three doodles per wave, which most beats do not have.
3. **Do doodles come back after a tear-off?** Recommend yes: fresh paper starts every beat at its first doodle (the counters reset with the sheet).
4. **At the 40-mark cap?** Recommend the oldest note gives way, as today. Doodles are the larger marks, so 40 is plenty (all 28 doodles plus scribbles); a beat's counter is not decreased when its oldest doodle is removed, so it does not redraw the same one.
5. **Scribbles: A (idle pen) or B (clinical)?** Recommend A: it matches the new direction and makes the page lighter. B is kept in the sheet for comparison.
6. **Keyboard holds.** Recommend the same as clicks: Enter (detail 0) on a held beat draws the next doodle; it has no point on the paper so the side is random, as today.
7. **Reduced motion.** Recommend as today: doodles appear whole, no stroke-by-stroke writing, no dry transition.
8. **Rare asides at 1 in 12.** Recommend yes, including "lupus?"; say if the House MD joke is too much for the site.
9. **"et al." and "Rx".** Both are mild jokes (co-author, doctor). Recommend keeping; they are the first to cut if anything reads as presumptuous.

## Risks and things that may not read at real scale

- Small details disappear at 3.6 px/mm (the phone): the stethoscope's ear tips, the rosette's scallops, the brain's folds, the ambulance's cross and roof light. The shapes still read as a mark, but the specifics only come out when you look closely, which is the intent ("slightly obvious").
- Handwriting under about 2 mm cap height ("R2: clarify", "merci mersi", "et al.") is the least legible thing on the sheet; they are scaled 0.7 to 0.8 and placed over free paper.
- Beats 7 to 15 have only 14 mm of pitch; doodles are kept to roughly 6 mm either side of the R peak. Two neighbors' doodles can meet in the 14 mm gap; `misfit` shifts the second away from the first.
- Beat 15 sits next to the printed "25 mm/s · 10 mm/mV" label; doodles there stay under 4.5 mm from the top.
