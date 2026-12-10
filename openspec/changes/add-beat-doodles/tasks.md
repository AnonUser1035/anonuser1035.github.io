## 1. Phase 1: spec and sketches

- [x] 1.1 Proposal, design and spec deltas
- [x] 1.2 Sketch sheet v1 (`sheet.html`), Ryan's review
- [x] 1.3 Redraw round 2 and sheet v2 (`sheet-v2.html`, `sheet-v2.png`); decisions recorded in design.md
- [ ] 1.4 Ryan approves sheet v2 (Persian script, Abbott mark, Star of Life, IV bag, doubled zzz)

## 2. Phase 2: implementation (after approval; `marks.js`, `marks.css`, `marks.test.ts` and new files only)

- [ ] 2.1 Add the new glyphs to `GLYPHS` (`e r c i a l f y z o u x t : < * ?`)
- [ ] 2.2 Add the doodle data and `doodle()` (anchors R, N, P, T; grid scale; tilt; dots and dashes; words; multi-part), plus the rosette and significance-bracket functions
- [ ] 2.3 Per-beat shuffled queues; a click draws the next doodle, then scribbles; a tear-off reshuffles every queue
- [ ] 2.4 Placement: try small offsets, keep the best `misfit`, so text stays off the trace, labels and other notes
- [ ] 2.5 Scribbles (loops, spiral, hatch, zigzag, retrace) and the "lupus?" aside (1 in 12, never a beat's first click, no queue use)
- [ ] 2.6 Remove the clinical kinds, `FAMILIES`, `part`, the unused helpers and glyphs
- [ ] 2.7 Rewrite `marks.test.ts` as in design.md; keep the ink, tear-off, cap, aria and reduced-motion tests
- [ ] 2.8 Update the "Pen marks" bullet in `AGENTS.md`
- [ ] 2.9 Check the build's size line, `npm test`, `npm run format`; check a 390 px phone and a 1280 px desktop in light and dark; screenshot every beat
- [ ] 2.10 Open a PR (do not push before approval)
