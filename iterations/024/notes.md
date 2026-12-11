---
iteration: 24
title: Colonies: borders decided by which colony's rings arrive first
date: 2026-12-11
parents: [23]
piece: examples/colonies-grown.ts (MODE=arrival; MODE=straight for comparison)
render: a-arrival.png, a-straight.png
---

## What changed

A second colonies script in which all colonies advance together, one layer
per tick. Each tick, a colony claims the ground its new ring reaches,
except ground another colony already holds (plus a gap). So ground goes to
whichever colony's rings actually get there first, and the borders follow
the colonies' real shapes.

In this iteration each colony's rings are still derived as if it were
alone; they are only cut where they cross into held ground.

The script also has `MODE=straight`, which reproduces iteration 23's rule
with the same starting points and the same styles per colony, so the rules
can be compared on one dish (dish a). Each colony has its own random
source, so it makes the same style choices in every mode.

Time is counted in layers: one tick, one layer for every colony still
growing, whatever the layer's thickness.

## Why

Iteration 23's straight borders ignored the colonies' shapes.

## Observed

- Borders are organic: they bulge where one colony pushed out a thick
  layer first, and they are different on every side.
- Borders are stepped. Ground is claimed a whole ring at a time, so a
  border is a staircase of ring-sized notches, not a smooth curve.
- A colony with thick layers advances further per tick and wins more
  ground (the green colony in dish a takes most of the upper right).
- Rings still end abruptly at the border.
