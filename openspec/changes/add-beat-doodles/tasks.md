## 1. Phase 1: spec and sketches (this change)

- [x] 1.1 Write proposal, design and spec deltas
- [x] 1.2 Sketch sheet (`sheet.html`, `sheet.png`) using the real hand pipeline
- [ ] 1.3 Ryan reviews the sheet and answers the open questions in design.md

## 2. Phase 2: implementation (after approval; `marks.js`, `marks.css`, `marks.test.ts` and new files only)

- [ ] 2.1 Add the new glyphs to `GLYPHS` (`e r c i a l f y z o u x t : < * ?`)
- [ ] 2.2 Add the doodle data (`DOODLES`, letter pairs) and `doodle()` (anchor, grid scale, tilt, dots, dashes, words, multi-part), plus the rosette function
- [ ] 2.3 Keep a per-beat counter; click `k` writes doodle `k`; track it per sheet and reset it on tear-off
- [ ] 2.4 Placement: try small offsets, keep the best `misfit`, so text stays off the trace, labels and other notes
- [ ] 2.5 Scribbles (loops, spiral, hatch, zigzag, retrace) once a beat's doodles are drawn (option A), or leave the clinical `KINDS` as the fallback (option B)
- [ ] 2.6 Rare asides (1 in 12, never the first click on a beat)
- [ ] 2.7 If option A: remove the clinical kinds, `FAMILIES`, `part`, unused helpers and glyphs; update `AGENTS.md` "Pen marks"
- [ ] 2.8 Rewrite `marks.test.ts` as in design.md; keep ink, tear-off, cap, aria and reduced-motion tests
- [ ] 2.9 Check the build's size line, `npm test`, `npm run format`; check on a 390 px phone and 1280 px desktop in light and dark; screenshot every beat
- [ ] 2.10 Open a PR (do not push before approval)
