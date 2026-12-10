## ADDED Requirements

### Requirement: Each beat has its own doodles

Every one of the strip's 15 beats SHALL have between 1 and 3 doodles made for its milestone, drawn on the trace itself in the single-stroke pen hand. Doodles SHALL NOT be private jokes, political, crude or solemn.

#### Scenario: Every beat can be doodled

- **WHEN** the homepage is built
- **THEN** each beat has at least 1 and at most 3 doodles, each a letter-pair stroke list or a short function over the existing pen helpers

#### Scenario: Attached and free doodles

- **WHEN** a doodle is drawn
- **THEN** an attached doodle (a jay on the R peak, ultrasound arcs, a kicked ball, a car on the T wave, a bracket over two peaks, the R2 arrow, a paper plane, a stethoscope) keeps its hook to the trace and varies its side, size and angle, and a free doodle goes wherever there is room near the click

### Requirement: A click draws one of the beat's remaining doodles at random

Each click on the held beat SHALL draw one of that beat's doodles that is not yet on the current sheet, chosen at random. A doodle SHALL be drawn at most once per sheet. The click's position SHALL choose where the doodle lands (a low click draws low, a high click high; a keyboard click uses a random point of the beat) and SHALL NOT choose which doodle is drawn.

#### Scenario: First click

- **WHEN** a beat is held and clicked for the first time on a sheet
- **THEN** one of its doodles is drawn, in crimson, stroke by stroke

#### Scenario: No repeats

- **WHEN** a beat with two doodles is clicked twice
- **THEN** both of its doodles are on the paper, each once

#### Scenario: Per-beat queues

- **WHEN** beat 3 has been clicked twice and beat 5 is clicked for the first time
- **THEN** beat 5 draws one of its own doodles

### Requirement: Every drawing is a little messy

Every drawing SHALL vary: hand, scale, tilt, mirroring where orientation does not matter (never text, the flag, the logo or the star), loops left open, overshot corners, a line gone over twice, and pen speed.

#### Scenario: Same doodle twice

- **WHEN** the same doodle is drawn on two sheets
- **THEN** the two differ in size, tilt and line

### Requirement: Scribbles once the doodles run out

Once all of a beat's doodles are on the sheet, each further click on it SHALL draw the next item of a shared idle pool (Cool S, cube, smiley, bolt, sun, cloud, stick figure, tic-tac-toe, tally, star, loops, or going over the wave again) from a per-sheet shuffle bag: nothing repeats until the whole pool has appeared, and a tear-off reshuffles it. The clinical annotations (circled waves, intervals with values, the rate) SHALL NOT be drawn.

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

At most once per sheet (about one click in twelve until it appears), never the first click on a beat, SHALL draw "lupus?" struck through in place of the next doodle, without using that doodle up.

#### Scenario: Aside does not consume a doodle

- **WHEN** the aside is drawn on a beat's second click
- **THEN** the beat's remaining doodles are still available

### Requirement: Persian thanks in correct script

The "thanks" doodle on the December 2024 beat SHALL be the Persian word مرسی (mersi) written right to left in two pieces, the meem joined to the reh and the seen joined to the final yeh, with its letter shapes traced from a typeset reference.

#### Scenario: Two pieces

- **WHEN** the doodle is drawn
- **THEN** it consists of two stroke groups, "مر" then "سی", with a gap between them because reh does not join forward

### Requirement: Ink and lifecycle are unchanged

Doodles SHALL be crimson while the beat is held and dry to `--color-pen` when another beat is held or none; they SHALL be written stroke by stroke and appear whole under reduced motion; they SHALL stay hidden from screen readers; when nothing fits anywhere the paper SHALL go into a frenzy (below) and no mark SHALL disappear.

#### Scenario: Wet to dry

- **WHEN** a doodle is drawn and another beat is then held
- **THEN** its stroke color changes from `--color-marker` to `--color-pen`

#### Scenario: Reduced motion

- **WHEN** `prefers-reduced-motion: reduce` is set
- **THEN** a doodle appears whole with no stroke animation

#### Scenario: Full paper

- **WHEN** a doodle fits nowhere at any size
- **THEN** the sheet is in a frenzy until it is torn off: no doodle is removed or faded, and every further click draws a scrawl

### Requirement: Nothing overlaps

Doodles SHALL NOT overlap each other, however fast the clicks come, and free doodles SHALL NOT overlap the trace or the printed labels. Placement SHALL use an occupancy map of the actual ink (0.5 mm cells, rasterized strokes with padding), reserved at click time. Attached doodles MAY touch the trace only where designed.

#### Scenario: Spam

- **WHEN** about 300 clicks land across the beats, some in rapid succession
- **THEN** no two marks' ink comes within the padding of each other, and free marks keep off the trace and labels

### Requirement: Doodles shrink as the paper fills

A free doodle SHALL be tried at a random size from about 0.75 to 1.3 times, then smaller down to the smallest that still reads at 5 px per mm, around the click; then further out, with a hand-drawn arrow back to its beat if it lands more than about a beat away.

#### Scenario: Crowded click

- **WHEN** the paper near a click is full
- **THEN** the doodle is drawn smaller, or further out with an arrow, before any mark gives way

### Requirement: Keyboard holds

A keyboard click (Enter, detail 0) on a held beat SHALL draw exactly as a pointer click does, at a random point of the beat.

#### Scenario: Enter on a held beat

- **WHEN** a beat is held with the keyboard and Enter is pressed
- **THEN** one of its remaining doodles is drawn

### Requirement: Compact, dependency-free encoding

Doodles SHALL be encoded as letter-pair strokes in the style of `GLYPHS` and drawn with the existing stroke, shake, write and draw functions; no dependency SHALL be added, and the homepage SHALL stay at about 23 KB gzipped (it was 21.6 KB).

#### Scenario: Size

- **WHEN** the site is built
- **THEN** the build's size line shows the homepage at about 23 KB gzipped, from 21.6 KB before the change

### Requirement: A full sheet goes into a frenzy

From the first click that fits nothing until the tear-off, every click SHALL draw one erratic single-stroke scrawl, and nothing SHALL be removed. Scrawls SHALL start a few millimetres across and grow, lengthen, speed up and turn wilder over about 18 clicks, then hold. They MAY overlap anything but SHALL stay on the paper. At most 120 scrawls SHALL be kept (the oldest scrawl is recycled, never a doodle), and the tear-off SHALL reset the frenzy.

#### Scenario: Frenzy grows

- **WHEN** a click fits nothing and clicking goes on
- **THEN** scrawls get larger and no doodle is removed

#### Scenario: Tear-off

- **WHEN** the printout is torn off in a frenzy
- **THEN** fresh paper draws doodles again and no scrawl until it fills
