---
iteration: 15
title: Stronger width modulation; round-ended segments; thickness wrap bug fixed
date: 2026-11-22
parents: [14]
---

## What changed

Piece:

- Thickness now rises from 9 to 27 at the centre of a dense region (it rose
  to 17 in iteration 14).
- Segments have round ends instead of square ones.
- Segments in the dense regions are longer and fewer. Each ring gets as many
  steps as it can hold while its shortest segment stays at least as long as
  the band is thick there (27 units); in iteration 14 the shortest were
  about 5 units. The long-to-short ratio is now `4 + i` (was `8 + i`).

Framework, two fixes:

- **Thickness did not wrap correctly.** `frequency` had a bug since it was
  written in iteration 10: for the stretch of the loop between the pattern's
  starting point and the centre of its first segment, it interpolated over
  the wrong span, giving a wrong thickness there and a hard step at the
  first segment's centre. This is very likely the discontinuity noticed on
  the inner rings in iteration 13, where the notes wrongly said the value
  wrapped correctly. Iterations 10 to 14 all contain it.
- **Round caps on bands of varying thickness** were sized from the thickness
  at the segment's end but placed further in, where the thickness differs,
  leaving small ticks where cap met band. The cap is now sized from the
  thickness at its own centre.

## Why

Iteration 14's thickness was not intense enough, and rounded interruptions
were wanted in place of hard edges.

The segment-length change was forced by the round ends: a round-ended
segment cannot be shorter than it is thick, so 5-unit segments in a 27-unit
band shrank to small dots, hiding the thickness exactly where it peaks (a
first render showed this).

## Observed

- Dense regions read as rows of fat pills and near-circular beads; the
  sparse stretches are long thin lines. The contrast between the two is
  much stronger than in iteration 14.
- "Dense" now means roughly three to seven beads per region, not a run of
  many short dashes.
- The stronger thickness makes the rings wavier before the bumps, and the
  six lobes after ring 10 are more pronounced. Creases still run outward
  from the bumps' feet (healing off).
- Where thickness tapers quickly the outer edge still shows slight
  stair-stepping in close-up, and a cap can be a little fatter than the
  band beside it.
- 37 rings reach the canvas edge.
