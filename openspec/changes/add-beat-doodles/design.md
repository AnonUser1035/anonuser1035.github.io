## Context

The homepage strip is 250 mm by 30 mm, the baseline 20 mm from the top, R peaks reaching 7 mm from the top, beats 14 to 20 mm apart (from beat 7 on about 14 mm, so the T wave nearly meets the next P wave and the free paper is above the trace and below the baseline). On a 1280 px desktop that is about 5 px/mm; a 390 px phone shows the strip about 900 px wide, 3.6 px/mm. A 6 mm doodle is 20 to 30 px on screen. Everything is judged at that scale.

`marks.js` already has the hand: `GLYPHS` (letter-pair strokes), `write`, `stroke` (smooth runs, corners at repeated points), `shake`, `draw` (bowed lines, unsteady points), `loop`, `hand()`, the wet and dry classes, stroke-by-stroke animation, the 40-note cap and `misfit` placement scoring. The doodles reuse all of it. The sheet (`sheet-v2.html`) runs the functions lifted from `marks.js`, so what is approved is what ships.

## Goals / Non-Goals

**Goals**: doodles that look like something a person would draw in pen on a real ECG printout (single stroke, varied, a little messy, never clip-art, nothing animating by itself); each says something about Ryan; nothing private, political, crude or solemn; lightweight and dependency-free.

**Non-Goals**: no new UI, label or hint; no change to the strip geometry, the caption model or the tear-off.

## Decisions (settled with Ryan after round 1)

1. **Scribbles: option A (idle pen). The clinical marks are retired.** Removed from `marks.js`: `boxed`, `parens`, `ring`, `asterisk`, `bracket`, `ticks`, `jot`, `sec`, `circled`, `named`, `measured`, `KINDS`, `FAMILIES`, `part`, the position-picking click logic, and the glyphs only they use (`H P Q S T / ≈` and digits 3, 4, 6 to 9). That is about 2.9 KB gzipped. The page no longer carries numbers a clinician could check, so `AGENTS.md` loses "every number is measured".
2. **Random order within a beat.** Each beat has a shuffled queue of its doodles. A click draws the next one in the queue; when the queue is empty, the click scribbles. The click position no longer chooses what is drawn; it only nudges which side scribbles and the aside prefer.
3. **A tear-off resets every beat.** Fresh paper reshuffles every queue, so a reader who tears off sees new things first.
4. **One aside kept: "lupus?" struck through** (House MD), about 1 click in 12, any beat, never the first click on a beat, and it does not use up a doodle. The "p<.05\*" aside is dropped.
5. **"et al." and "Rx" stay.**

At the 40-note cap the oldest note gives way, as today; a beat's queue is not refilled when its oldest doodle is removed (it scribbles instead of repeating). Keyboard Enter on a held beat (detail 0) draws exactly as a click, with the preferred side random. Under reduced motion doodles appear whole.

## The doodles

All 28, by beat. Doodles are drawn in random order within a beat.

| #   | Beat                               | Doodles                                                                                                                                                                                                             |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Jun 2022, first research jobs      | a circle with a hand-lettered "a" (Abbott's mark); the Texas flag: hoist band with the lone star, the horizontal split of the fly, a short pole                                                                     |
| 2   | Aug 2023, Hopkins                  | a jay (crest, tail) perched on the R tip; a brain in side view (cerebrum with gyri, temporal lobe, cerebellum, stem)                                                                                                |
| 3   | Aug 2024, Thakor Lab               | three converging arcs and a dot at the R tip; "bp" with a down arrow                                                                                                                                                |
| 4   | Sep 2024, rugby                    | a ball kicked from the T wave's top in a dotted arc that lands on the next R tip; a stick runner with the ball and speed lines (the wing)                                                                           |
| 5   | Dec 2024, Iranian Cultural Society | a pomegranate (round, crown of pointed sepals, ridges); **مرسی** (mersi) in Persian script, right to left, as two pieces: the meem's head and tail joined to the reh, then the seen's teeth joined to the final yeh |
| 6   | May 2025, Neuro Safety Systems     | a box truck with a cab and three wheels (the fleet pivot); a sleeping guy on a pillow with closed eyes and "z z z"                                                                                                  |
| 7   | Jun 2025, PURA poster              | a paper plane on a dashed trail climbing over the peak; a poster on an easel                                                                                                                                        |
| 8   | Nov 2025, EMT and fire             | an ambulance below the baseline; a Star of Life (outlined arms, staff and snake); a leather fire helmet (comb, front shield, long back brim)                                                                        |
| 9   | Nov 2025, Scientific Reports       | a significance bracket from this beat's R peak to the next with "\*" on top; an error bar over the R tip; "et al."                                                                                                  |
| 10  | Feb 2026, Cho Lab                  | an earbud (bulb, nozzle, stem; no logo); the ear alone, with an inner spiral                                                                                                                                        |
| 11  | Apr 2026, DMD paper, Best Poster   | a scalloped rosette with a "1" and two ribbon tails                                                                                                                                                                 |
| 12  | Jul 2026, AURIS                    | a rat's face (round ears, pointed snout, eyes, whiskers); "R2: clarify" with a long arrow down to the T wave's peak                                                                                                 |
| 13  | Oct 2026, Nature Biomed Eng        | a gauge with a needle; an IV bag with drip chamber and line                                                                                                                                                         |
| 14  | Nov 2026, "Fighting Sleep"         | a car riding the T wave's top with "z z"; a road in perspective with a dashed center line                                                                                                                           |
| 15  | Now, medical school                | a stethoscope (two earpiece tips, Y, one tube, chestpiece with an inner ring) beside the peak; "Rx"                                                                                                                 |

Choices Ryan asked me to make:

- **Star of Life: kept.** At 5 px/mm the outlined six-arm star reads as the symbol; the snake in the staff is only visible when you look closely. If Ryan finds it weak it goes, leaving the ambulance and the helmet.
- **Nature BME: the IV bag** (a norepinephrine infusion closes the loop). A control block diagram with a feedback arrow was sketched too; at 5 px/mm its two boxes and loop read as a pair of glasses, so it is not used.
- **zzz at beats 6 and 14.** Both keep their zzz (the sheet shows them side by side); the beat 6 doodle is a sleeping guy, the beat 14 one a car, so the pairs differ in what the z's belong to. If Ryan finds it repeats, the z's go from beat 14.
- Persian script: the sheet shows the typeset word (Geeza Pro) next to the strokes, which were traced from the thinned outline of that typeset word, so the letter shapes and the joins are the typeset ones. Reh does not join forward, so there is a gap between the two pieces.
- Abbott: drawn from memory as a circle with a lowercase "a"; Ryan should confirm it is how he remembers the mark.
- R2 in "R2: clarify" is Reviewer 2, not an ECG term (a second R wave is R′). The arrow is anchored to the T peak, so it lands on the T wave whatever the beat's rate.

Dropped over both rounds: a lone star on its own, streamlines, a neuron (read as a stick figure), wings (read as a bat), an eye, a yawning face, a paisley, a drop in a loop, a wrist watch, a swerve, a draped stethoscope (read as a tent).

## Encoding

A doodle is a few strokes written as letter pairs on a 25 by 25 grid, like `GLYPHS`: `[anchor, dx, dy, u, "strokes", ...words]`. `u` is the mm per grid cell (0.2 to 0.8, chosen per doodle to fit), `(dx, dy)` is the grid's center from the anchor, strokes are separated by spaces, a repeated point is a corner, a leading `.` or `:` makes a dotted or dashed stroke. Anchors are the beat's R tip, the next beat's R tip, the P peak or the T peak (the T peak moves with the rate, so doodles that sit on it use it). Words are `[text, x, y, scale, align]` written with `write()`. A doodle can be several parts at their own scale (`['*', part, part]`), which the rugby kick, the Persian word and the R2 arrow need. Three are short functions over the existing helpers: the rosette (`loop(..., 'scallop')`), the significance bracket (it spans two R peaks) and the scribbles.

Every drawing varies: the hand (`hand()`), grid scale (plus or minus 5 percent), a small tilt, unsteady points, bowed straight lines.

New glyphs, single stroke: `e r c i a l f y z o u x t`, `:`, `<`, `*`, `?` (`<` and `?` can go if unused).

Doodles may touch the trace. Text is placed by the existing `misfit` score (off the trace, the printed labels and other notes), so a doodle is tried at a few small offsets and the best fit is drawn.

## Scribbles and the aside

Five scribbles, all through `draw()`: a row of cursive loops, a spiral, cross-hatching in a patch, a zigzag, and going over the wave again (the pen re-tracing the beat a fraction of a millimeter off, sampled from the drawn trace path). Each lands on free paper beside the beat chosen by `misfit`. The aside is "lupus?" in the hand with a stroke through it.

## Tests

`marks.test.ts` today checks clinical numbers against the waveform; those go. In their place, seeded as now:

- every beat has 1 to 3 doodles; a beat's clicks draw each of them exactly once (in any order), then scribble
- the order differs between seeds, and a tear-off reshuffles it
- each doodle stays on the paper; its text stays clear of the printed labels
- wet while held, dry after another hold, gone with the tear-off, the 40-note cap, hidden from screen readers, whole under reduced motion
- the aside never lands on the first click of a beat and does not consume a doodle
- decode checks: every doodle's letters are inside `a` to `y`, every character in a doodle's text has a glyph, and the Persian doodle is two parts
- an allowlist of the words doodles may write (`bp`, `et al.`, `R2: clarify`, `Rx`, `z`, `lupus?`, `1`, `a`, `*`), so nothing private slips in

## Size

With the repo's own minifier: `marks.js` is 19.1 KB minified, 7.3 KB gzipped. Retiring the clinical marks and their glyphs saves about 2.9 KB gzipped. The doodle data is 1.5 KB gzipped, and with the runtime, scribbles, aside and glyphs the additions are about 3.2 KB gzipped. Net about +0.4 KB, taking the homepage from 21.6 KB to about 22.0 KB gzipped (the rewritten click handler and queue are inside that estimate). `marks.css` is unchanged.

## Risks

- Small details disappear at 3.6 px/mm (phone): the stethoscope's ear tips, the helmet shield, the rat's whiskers, the snake in the Star of Life, the poster's chart lines. The shapes read as marks; the specifics come out when you look closely, which is the intent.
- Handwriting under about 2 mm cap height ("R2: clarify", "et al.", the Persian word) is the least legible thing on the sheet.
- Beats 7 to 15 are 14 mm apart; neighbors' doodles can meet and `misfit` moves the later one.
- Beat 15 sits near the printed "25 mm/s · 10 mm/mV" label; its doodles stay below that.
- Two beats carry zzz (6 and 14); see above.

## Phase 2: as built

Ryan's review of sheet v2 changed the art and the placement; this is what shipped on `feat/doodles`.

**Art changes.** The Abbott doodle is the real mark (a rounded lowercase "a" spiral), traced from the Wikimedia Commons SVG (parsed as data, never run) into one pen stroke; the error bar is dropped (it read as a capital I); the earbud is an AirPod (round bulb, short angled nozzle, straight stem); the fire helmet has a domed crown, a front shield, a short front lip and a brim swept down and long at the back. A few fine details were trimmed for weight (a pomegranate ridge, a rat whisker pair, the brain's stem, the ambulance light).

**Placement.** A click lands where it is: the beat's hit area spans the full paper height and the click point is mapped to mm from the strip's on-screen rectangle (so the phone scroller works unchanged). Doodles are attached (hook to the trace, varied side, size and angle) or free (anywhere with room near the click). An occupancy map (`Uint8Array`, 0.5 mm cells) holds the ink of every mark, dilated one cell; the trace, labels, pen dot and paper edge are printed cells. A candidate is tested sample by sample before it is built, so rapid clicks cannot collide. Free doodles try a random size from 0.8 to 1.3 times, then 0.86 times each step down to 0.55, at 40 spots around the click (nearest wins, a little chance in it); then 160 spots further out at the three smallest sizes, with a hand-drawn arrow back if it lands more than 15 mm away. When nothing fits, the oldest mark fades out (CSS), its cells are freed and placement retries.

**Hand.** Closed loops are left open or run past their start, corners are overshot now and then, one line in eight doodles is gone over twice, pen speed varies per stroke, free doodles tilt up to about 15 degrees, and the car, truck, ambulance, rat, plane and jay mirror. Text is never mirrored.

**Mechanics.** Per-beat shuffled queues and click counts live in the script; a missing `.strip-notes` layer (the tear-off removes it) is the signal to reset marks, occupancy and queues. "lupus?" is a free doodle in its own right, 1 click in 12, never a beat's first.

**Scribbles.** Hatching and zigzag were dropped for weight; loops, a spiral and the retraced wave remain.

**Size.** 21.6 KB to 23.2 KB gzipped (target 23 KB; the 28 doodles are 1.2 KB of that). Placement takes about 1 to 6 ms a click.

## Phase 3: as built

- Strokes are delta-encoded (two absolute letters, then one character per step of up to 4 cells), which paid for the new art.
- Library 15 is the shared idle pool; a shuffle bag per sheet empties before it refills, and a tear-off clears it. The spiral scribble and spring doodle were cut for size; hatch and zigzag did not fit.
- Cool S is drawn on whole 0.7 mm cells as the classic outline plus two pillar strokes; small doodles get a steadier hand.
- "lupus?" is capped at one per sheet.
- Build size 24.0 KB gzipped (23.2 KB before).

- Follow-up: the Cool S is traced from the Wikipedia outline as 14 straight segments and drawn crisp (doodle flag `s`: no bow, shake, overshoot or tilt; also used for the heart, goalposts, estekan, electrode and footprints). Leader arrows are drawn only for a beat's own doodles, never for the idle pool. Crab, estekan, footprints, electrode, goalposts and heart were redrawn; the stroke simplification tolerance went to 0.4 mm to stay at 24.0 KB.

## Phase 4: frenzy

- The oldest-gives-way fade is gone (and its CSS). The first click that fits nothing sets `raving`; from then every click calls `rave()`, one scrawl from `scrawl(x, y, e)` where e is the click count over 18, capped at 1 (step length, step count and reversals rise with e; half the scrawls are back-and-forth hatching creeping along a line, half a momentum walk with reversals and twirls). Points reflect at the paper's edge. The same generator, tight, draws the idle "loops".
- Scrawls fill no occupancy cells and may overlap everything; the pen runs 1.5 to 3 times faster with a little width variation. Past 120 scrawls the oldest scrawl element is removed; doodles are never recycled. The minifier misreads `x++ / n` as a regex start, so write the increment on its own line.
- Size: 24.2 KB gzipped.
