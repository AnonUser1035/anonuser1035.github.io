## Why

The pen marks are clinician-style annotations (a circled P wave, a bracketed QRS with "0.08", the rate, the 300 rule). Ryan called them "scientifically accurate but not fun whatsoever." The homepage is a minimal letter, and since the scroll intro was removed the pen marks and the tear-off are the only playful things left. The marks should say something about him, not about the waveform.

## What Changes

- Every one of the 15 beats gets 1 to 3 hand-drawn doodles made for its milestone, drawn on the trace itself (a jay perched on the R peak, a paper plane climbing over it), not stickers beside it.
- Each click on a held beat draws one of that beat's doodles that is not yet on the paper, picked at random, in the existing single-stroke pen hand, crimson while wet, drying to `--color-pen` navy.
- Once all of a beat's doodles are drawn, further clicks scribble (idle pen: loops, a spiral, cross-hatching, a zigzag, going over the wave again).
- A tear-off resets every beat: fresh paper draws each beat's doodles again, in a new random order.
- A rare aside (about 1 click in 12, any beat) can draw "lupus?" struck through. It does not use up a doodle.
- **BREAKING (internal)**: the clinical marks are retired. Their kinds, helpers, click-position logic and clinical-only glyphs are removed from `marks.js`, and `marks.test.ts` is rewritten.
- The doodles are letter-pair strokes in the style of `GLYPHS`, drawn with the existing stroke, shake, write and draw machinery. No dependencies.

Round 1 sketched the doodles and Ryan reviewed them; round 2 (this version) redrew the ones he marked. Nothing under `src/` changes until he approves the second sheet.

## Capabilities

### New Capabilities

- `beat-doodles`: what a click on a held beat draws (a random per-beat doodle, then scribbles), how doodles are encoded and inked, and how they behave with the tear-off, the 40-mark cap, keyboard holds and reduced motion.

### Modified Capabilities

None. The `openspec/specs/` folder is empty; the older changes in this repo describe a previous version of the site and are ignored.

## Impact

- Code (phase 2): `src/client/marks.js`, `src/styles/marks.css` (probably unchanged), `src/client/__tests__/marks.test.ts`, and new files if the data is split out. If `strip.js` or `strip.ts` would need a change, that goes back to Ryan.
- Weight: marks.js loses about 2.9 KB gzipped (clinical marks and glyphs) and gains about 3.2 KB (doodle data 1.5 KB, runtime, scribbles, new glyphs), so net about +0.4 KB gzipped on a homepage that is 21.6 KB now.
- Docs: the "Pen marks" bullet in `AGENTS.md` is rewritten when the feature ships.
- Sketches: `/private/tmp/claude-501/s/878824616873/scratchpad/doodles/sheet-v2.html` and `sheet-v2.png`.
