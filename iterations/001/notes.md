---
iteration: 1
title: Nested expanded contours, interruptions shape the contour
date: 2026-11-22
parents: []
---

## What it is

The first piece. A rounded triangle seeds 47 layers. Each layer is a stroke
along the expanded contour of the layer before it (expansion 14 units), and
the stroke rule varies with the layer index `i`:

- Thickness is sinusoidal: base `9 + 3 sin(0.45 i)`, depth growing with `i`,
  `3 + (i mod 7)` cycles round the loop.
- Layers with `i mod 5 = 3` are interrupted into `3 + i` round-capped segments.
- Layers with `i mod 9 = 7` are interrupted into 3 butt-capped segments.

Every interruption is part of the form, so the next layer's contour is derived
from the interrupted shape.

## Why

To prove the model end to end: curve, stroke with modulation and
interruption, contour extraction, expansion, and back to a curve.

## Observed

- Thickness bumps echo outward through later layers and slowly smooth away.
- Where gaps are wider than the expansion can bridge, the contour splits and
  the next layer draws a capsule round each segment.

## Caveat

The tag `iter-1` was created after the fact. The piece's rule is the original
one, but the framework in that commit already includes the `envelope`
mechanism from iteration 2 (unused here). The render is identical in kind.
