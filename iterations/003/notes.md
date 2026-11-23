---
iteration: 3
title: All contours uninterrupted; regular and rhythmic interruptions
date: 2026-11-22
parents: [2]
---

## What changed

Framework: an interruption is now a general pattern of segments
(`[start, length]` in degrees) rather than only "count and gap". Two
generators produce patterns:

- `regular({count, gap, phase})`: equal segments, equal gaps.
- `rhythm({cycles, steps, ratio, gap, phase})`: segment lengths fall
  geometrically from longest to shortest over `steps` segments, then climb
  back, `cycles` times round the loop. `ratio` is longest over shortest. Gaps
  stay constant.

Piece: every interruption is render-only (`affectsContour: false`), so every
contour follows the whole ring. Layers cycle through three kinds by index `i`:

- `i mod 3 = 0`: uninterrupted.
- `i mod 3 = 1`: rhythmic, `1 + (i mod 4)` cycles, `4 + floor(i / 5)` steps,
  ratio `8 + i / 2`.
- `i mod 3 = 2`: regular, `4 + i` segments.

Gaps are 9 world units on every ring (converted to degrees per ring), so they
look the same near the centre and at the edge. Caps are round, except butt
where `i mod 4 = 1`. Thickness modulation is unchanged from iteration 2.

## Why

To see the piece with interruption as pure surface rhythm, separated from the
structure of the contours, and to get interruptions that breathe (long to
very short and back) instead of only ticking evenly.

## Observed

- The capsule chains of iterations 1 and 2 are gone; the rings flow smoothly
  and only thickness modulation echoes outward.
- Rhythmic layers read as runs of dots swelling into long bars. With one cycle
  the dots cluster on one side of the ring; with several they form spokes of
  fine texture.
- The shortest segments collapse to dots smaller than the stroke width, since
  a round-capped segment shorter than its width becomes a circle of its length.
