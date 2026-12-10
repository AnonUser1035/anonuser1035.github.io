## Why

The pen marks are clinician-style annotations (a circled P wave, a bracketed QRS with "0.08", the rate, the 300 rule). Ryan called them "scientifically accurate but not fun whatsoever." The homepage is a minimal letter, and since the scroll intro was removed the pen marks and the tear-off are the only playful things left. They should say something about him, not about the waveform.

## What Changes

- Every one of the 15 beats gets 1 to 3 hand-drawn doodles made for its milestone, drawn on the trace itself (a jay perched on the R peak, a paper plane climbing over it, a stethoscope draped over it), not stickers beside it.
- Each click on a held beat draws that beat's next doodle, in the existing single-stroke pen hand, crimson while wet, drying to `--color-pen` navy.
- Once a beat's doodles have all been drawn, further clicks on it draw idle scribbles (loops, a spiral, cross-hatching, a zigzag, going over the wave again). The clinical marks are kept as an alternative, option B, until Ryan picks.
- A rare aside (about 1 click in 12, any beat) can replace the next doodle: "lupus?" struck through, or "p < .05 *".
- The doodles are encoded as letter-pair strokes in the same style as `GLYPHS`, with about 17 new glyphs, reusing the stroke, shake, write and draw machinery in `marks.js`. No dependencies.
- **BREAKING (internal, if option A is chosen)**: the click-position logic (`part`, `FAMILIES`) and the clinical kinds go; `marks.test.ts` is rewritten.

Phase 1 (this change) is the spec plus a sketch sheet only. Nothing under `src/` changes until Ryan approves the doodles.

## Capabilities

### New Capabilities

- `beat-doodles`: what a click on a held beat draws (a per-beat doodle sequence, then scribbles), how doodles are encoded and inked, and how they behave with the tear-off, the 40-mark cap, keyboard holds and reduced motion.

### Modified Capabilities

None. The `openspec/specs/` folder is empty; the older changes in this repo describe a previous version of the site and are ignored.

## Impact

- Code (phase 2): `src/client/marks.js`, `src/styles/marks.css` (probably unchanged), `src/client/__tests__/marks.test.ts`, and a new `src/client/doodles.js` only if the data is split out. Nothing else is expected to change. If `strip.js` or `strip.ts` would need a change (for example a new data attribute), that goes back to Ryan rather than being edited in parallel with the page-weight cleanup.
- Weight: about +2.9 KB gzipped on the homepage if the clinical marks stay (23.8 KB to about 26.7 KB), about +0.15 KB net if they are retired (see design.md).
- Docs: the "Pen marks" bullet in `AGENTS.md` is rewritten when the feature ships.
- Sketches: `/private/tmp/claude-501/s/878824616873/scratchpad/doodles/sheet.html` and `sheet.png`.
