## 1. Phase 1: spec and sketches

- [x] 1.1 Proposal, design and spec deltas
- [x] 1.2 Sketch sheet v1 (`sheet.html`), Ryan's review
- [x] 1.3 Redraw round 2 and sheet v2 (`sheet-v2.html`, `sheet-v2.png`); decisions recorded in design.md
- [x] 1.4 Ryan approves sheet v2 (Persian script, Star of Life, IV bag, doubled zzz); Abbott mark, error bar, earbud and helmet redrawn

## 2. Phase 2: implementation

- [x] 2.1 Add the new glyphs to `GLYPHS` (`e r c i a l f y z o u x t : < * ?`)
- [x] 2.2 Add the doodle data and `doodle()` (anchors R, N, P, T; grid scale; tilt; dots and dashes; words; multi-part), plus the rosette and significance-bracket functions
- [x] 2.3 Per-beat shuffled queues; a click draws the next doodle, then scribbles; a tear-off reshuffles every queue
- [x] 2.4 Placement: click-seeded, occupancy map of the ink, shrink to fit, arrow back, oldest fades when full
- [x] 2.5 Scribbles (loops, spiral, retrace) and the "lupus?" aside (1 in 12, never a beat's first click, no queue use)
- [x] 2.6 Remove the clinical kinds, `FAMILIES`, `part`, the unused helpers and glyphs
- [x] 2.7 Rewrite `marks.test.ts` as in design.md; keep the ink, tear-off, cap, aria and reduced-motion tests
- [x] 2.8 Update the "Pen marks" bullet in `AGENTS.md`
- [x] 2.9 Check the build's size line (23.2 KB), `npm test`, lint, type-check, format; screenshots at 1280 px and 390 px (light)
- [x] 2.10 Open a PR (do not push before approval)

## Phase 3: idle pool and three per beat

- [x] 3.1 Three own doodles per beat (pretzel dropped for a speech bubble on beat 7)
- [x] 3.2 Idle pool of Cool S, cube, smiley, bolt, sun, cloud, stick figure, tic-tac-toe, tally, star, loops, retrace via a per-sheet shuffle bag
- [x] 3.3 "lupus?" at most once per sheet
- [x] 3.4 Delta-encoded stroke data to hold the build at 24.0 KB gzipped
- [x] 3.5 Tests: three per beat, pool no repeats, lupus once, 300-click non-overlap

## Phase 4: frenzy

- [x] 4.1 Remove the oldest-fades eviction and its CSS
- [x] 4.2 Escalating scrawls from the first click that fits nothing, bounded DOM (120), reset on tear-off
- [x] 4.3 Tests: no removals, growth, on paper, DOM cap, tear-off reset, reduced motion
