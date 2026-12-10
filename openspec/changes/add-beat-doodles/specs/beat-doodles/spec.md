## ADDED Requirements

### Requirement: Each beat has its own doodles

Every one of the strip's 15 beats SHALL have between 1 and 3 doodles made for its milestone, drawn on the trace itself in the single-stroke pen hand. Doodles SHALL NOT be private jokes, political, crude or solemn.

#### Scenario: Every beat can be doodled

- **WHEN** the homepage is built
- **THEN** each beat has at least 1 and at most 3 doodles, each a letter-pair stroke list or a short function over the existing pen helpers

#### Scenario: Doodles sit on the trace

- **WHEN** a doodle is drawn
- **THEN** it is placed from its beat's R tip, P peak, T peak or the next beat's R tip, so that it touches or overlaps the trace rather than floating beside it

### Requirement: A click draws one of the beat's remaining doodles at random

Each click on the held beat SHALL draw one of that beat's doodles that is not yet on the current sheet, chosen at random. A doodle SHALL be drawn at most once per sheet. The click's position SHALL NOT choose which doodle is drawn. Every drawing SHALL vary (hand, scale, tilt, unsteadiness).

#### Scenario: First click

- **WHEN** a beat is held and clicked for the first time on a sheet
- **THEN** one of its doodles is drawn, in crimson, stroke by stroke

#### Scenario: No repeats

- **WHEN** a beat with two doodles is clicked twice
- **THEN** both of its doodles are on the paper, each once

#### Scenario: Per-beat queues

- **WHEN** beat 3 has been clicked twice and beat 5 is clicked for the first time
- **THEN** beat 5 draws one of its own doodles

### Requirement: Scribbles once the doodles run out

Once all of a beat's doodles are on the sheet, each further click on it SHALL draw an idle-pen scribble on free paper beside it: loops, a spiral, cross-hatching, a zigzag, or going over the wave again. The clinical annotations (circled waves, intervals with values, the rate) SHALL NOT be drawn.

#### Scenario: Doodles used up

- **WHEN** a beat with two doodles has been clicked three times
- **THEN** the third click draws a scribble and not a third doodle

#### Scenario: Scribbles stay off the printed labels

- **WHEN** a scribble is placed
- **THEN** it does not cover the printed labels or the year ticks

### Requirement: A tear-off resets every beat

When the printout is torn off and fresh paper prints, all doodles, scribbles and asides SHALL leave with the torn sheet, and every beat's doodles SHALL be available again in a new random order.

#### Scenario: Fresh paper

- **WHEN** the printout is torn off and the same beat is clicked again
- **THEN** one of its doodles is drawn, and over several tear-offs the first doodle drawn on a beat is not always the same

### Requirement: Rare aside

About one click in twelve on any beat, never the first click on a beat, SHALL draw "lupus?" struck through in place of the next doodle, without using that doodle up.

#### Scenario: Aside does not consume a doodle

- **WHEN** the aside is drawn on a beat's second click
- **THEN** the beat's remaining doodles are still available

### Requirement: Persian thanks in correct script

The "thanks" doodle on the December 2024 beat SHALL be the Persian word مرسی (mersi) written right to left in two pieces, the meem joined to the reh and the seen joined to the final yeh, with its letter shapes traced from a typeset reference.

#### Scenario: Two pieces

- **WHEN** the doodle is drawn
- **THEN** it consists of two stroke groups, "مر" then "سی", with a gap between them because reh does not join forward

### Requirement: Ink and lifecycle are unchanged

Doodles SHALL be crimson while the beat is held and dry to `--color-pen` when another beat is held or none; they SHALL be written stroke by stroke and appear whole under reduced motion; they SHALL stay hidden from screen readers; the paper SHALL hold 40 notes before the oldest gives way.

#### Scenario: Wet to dry

- **WHEN** a doodle is drawn and another beat is then held
- **THEN** its stroke color changes from `--color-marker` to `--color-pen`

#### Scenario: Reduced motion

- **WHEN** `prefers-reduced-motion: reduce` is set
- **THEN** a doodle appears whole with no stroke animation

#### Scenario: Cap

- **WHEN** the 41st note is written
- **THEN** the oldest note is removed and the removed doodle is not redrawn on that beat

### Requirement: Keyboard holds

A keyboard click (Enter, detail 0) on a held beat SHALL draw exactly as a pointer click does, with the preferred side for scribbles chosen at random.

#### Scenario: Enter on a held beat

- **WHEN** a beat is held with the keyboard and Enter is pressed
- **THEN** one of its remaining doodles is drawn

### Requirement: Compact, dependency-free encoding

Doodles SHALL be encoded as letter-pair strokes in the style of `GLYPHS` and drawn with the existing stroke, shake, write and draw functions; no dependency SHALL be added, and retiring the clinical marks SHALL leave the homepage within about 0.6 KB gzipped of its size before this change.

#### Scenario: Size

- **WHEN** the site is built
- **THEN** the build's size line shows the homepage within about 0.6 KB gzipped of the size before the change
