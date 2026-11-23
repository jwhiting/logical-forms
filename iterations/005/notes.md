---
iteration: 5
title: Thickness variance pushes outward only
date: 2026-11-22
parents: [4]
---

## What changed

Framework: a stroke has a new choice, `variance: 'both' | 'outward'`.

- `'both'` (the default, and what iterations 1 to 4 did) keeps the band
  centred on its curve, so a thick part pushes the outer edge out and the
  inner edge in equally.
- `'outward'` holds the inner edge at a constant distance from the curve and
  puts all the variation on the outer edge. The inner edge therefore stays
  parallel to the expanded contour of the layer before.

A new thickness function, `swell`, only ever adds to its base (base up to
base + amp and back), where `wave` swings above and below.

Piece: the variance layers (6, 15, 24, 33, 42) now use
`swell({base: 9, amp: 14})` with `variance: 'outward'`, so they run from 9 to
23 units thick. Everything else is as in iteration 4: constant 9 elsewhere,
interruptions render-only, same undulation counts (5, 3, 8, 4, 11).

## Why

In iteration 4 a variance layer disturbed the spacing on both of its sides:
its inner edge wandered relative to the layer inside it. The intent is that a
layer's variance is something it adds outward, a consequence for what comes
after, while it still sits cleanly against what came before.

## Observed

- The dark gap on the inside of each variance layer is now even all the way
  round; only the outside bulges.
- The bulges are larger than in iteration 4 (up to 14 units outward against
  7), so the lobes carried by later rings are more pronounced and the piece
  reaches the canvas edge in 45 layers instead of 47.

## Limitation

Interrupted strokes in outward mode get butt ends; round caps are not defined
for a band that is not centred on its curve. No layer in this piece combines
the two.
