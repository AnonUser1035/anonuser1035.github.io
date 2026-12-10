## ADDED Requirements

### Requirement: Each beat has its own doodles

Every one of the strip's 15 beats SHALL have between 1 and 3 doodles made for its milestone, drawn on the trace itself in the single-stroke pen hand, in a fixed order. Doodles SHALL NOT be private jokes, political, crude or solemn.

#### Scenario: Every beat can be doodled

- **WHEN** the homepage is built
- **THEN** each beat has at least 1 and at most 3 doodles, and every doodle is a letter-pair stroke list or a short function over the existing pen helpers

#### Scenario: Doodles sit on the trace

- **WHEN** a doodle is drawn
- **THEN** it is placed relative to its beat's R tip, P peak, T peak or the next beat's R tip, so that it touches or overlaps the trace rather than floating beside it

### Requirement: A click draws the beat's next doodle

Each click on the held beat SHALL draw that beat's next doodle that has not yet been drawn on the current sheet. The doodle SHALL vary on every drawing (hand, scale, tilt, unsteadiness). The click's position SHALL NOT choose which doodle is drawn.

#### Scenario: First click

- **WHEN** a beat is held for the first time and clicked
- **THEN** its first doodle is drawn, in crimson, stroke by stroke

#### Scenario: Second click

- **WHEN** a beat that has one doodle drawn is clicked again
- **THEN** its second doodle is drawn if it has one

#### Scenario: Per-beat counters

- **WHEN** beat 3 has been clicked twice and beat 5 is clicked for the first time
- **THEN** beat 5 draws its first doodle

### Requirement: Scribbles once the doodles run out

Once all of a beat's doodles are drawn, each further click on it SHALL draw a scribble beside it (option A: loops, a spiral, cross-hatching, a zigzag, or going over the wave again) in free paper. Until Ryan chooses, the existing clinical annotations are the alternative (option B).

#### Scenario: Doodles used up

- **WHEN** a beat with two doodles has been clicked three times
- **THEN** the third click draws a scribble and not a third doodle

#### Scenario: Scribbles stay off the printed labels

- **WHEN** a scribble is placed
- **THEN** it does not cover the printed labels, the year ticks or the trace's QRS, and prefers the side that was clicked

### Requirement: Rare asides

About one click in twelve, never the first click on a beat, SHALL draw an aside ("lupus?" struck through, or "p<.05*") in place of the next doodle, without using that doodle up.

#### Scenario: Aside does not consume a doodle

- **WHEN** an aside is drawn on a beat's second click
- **THEN** the beat's next click still draws its second doodle

### Requirement: Ink and lifecycle are unchanged

Doodles SHALL be crimson while the beat is held and dry to `--color-pen` when another beat is held or none; they SHALL be written stroke by stroke and appear whole under reduced motion; they SHALL stay hidden from screen readers; they SHALL leave with the torn sheet, and fresh paper SHALL start every beat at its first doodle again; the paper SHALL hold 40 notes before the oldest gives way.

#### Scenario: Wet to dry

- **WHEN** a doodle is drawn and another beat is then held
- **THEN** the doodle's stroke color changes from `--color-marker` to `--color-pen`

#### Scenario: Tear-off resets the sequence

- **WHEN** the printout is torn off and fresh paper prints
- **THEN** all doodles are gone and the next click on any beat draws its first doodle

#### Scenario: Reduced motion

- **WHEN** `prefers-reduced-motion: reduce` is set
- **THEN** a doodle appears whole with no stroke animation

#### Scenario: Cap

- **WHEN** the 41st note is written
- **THEN** the oldest note is removed and no beat's counter goes back

### Requirement: Keyboard holds

A keyboard click (Enter, detail 0) on a held beat SHALL draw the next doodle exactly as a pointer click does, with the preferred side chosen at random.

#### Scenario: Enter on a held beat

- **WHEN** a beat is held with the keyboard and Enter is pressed
- **THEN** its next doodle is drawn

### Requirement: Compact, dependency-free encoding

Doodles SHALL be encoded as letter-pair strokes in the style of `GLYPHS` and drawn with the existing stroke, shake, write and draw functions; no dependency SHALL be added, and the doodles SHALL add no more than about 3 KB gzipped to the homepage (about 0.2 KB net if the clinical marks are retired).

#### Scenario: Size

- **WHEN** the site is built
- **THEN** the build's size line shows the homepage within about 3 KB gzipped of 23.8 KB
