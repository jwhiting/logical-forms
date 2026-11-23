---
iteration: 12
title: A semicircular bump in one layer's path
date: 2026-11-22
parents: [11]
---

## What changed

Framework: `bump(curve, {at, radius})` adds a semicircular detour to a loop.
Travelling round the loop, the path turns 90 degrees right (outward), sweeps
a half circle to the left, arrives back on its line and turns 90 degrees
right to carry on. `at` is where the middle of the bump sits (degrees of the
loop); the half circle is built on the straight line between its two feet.

Piece: layer 9 (an uninterrupted layer) gets one bump of radius 55 at 60
degrees, the upper right. Everything else is as in iteration 11. The bump is
part of the layer's path, so it is part of its contour and later layers
derive from it.

## Why

To try a deliberate, geometric deviation in a single layer's line, as
opposed to the continuous thickness variance used so far.

## Observed

- The bump reads as a small arch standing on its ring, with a dark
  half-disc pocket under it: the space between the arch and the ring inside
  it, which no layer fills.
- The layers outside wrap over the arch. The two square corners at the
  arch's feet become creases in the next contours (dip radius 11 at layer
  10), which the already-running healing smooths within a few layers, so
  the bump fades into a broad lobe further out.
- A first render at radius 30 was correct but too small to read clearly; it
  appeared as a small dark half-moon.
- 39 layers reach the canvas edge (38 in iteration 11).
