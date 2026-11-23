---
iteration: 13
title: Crease healing off; thickness made smooth
date: 2026-11-22
parents: [12]
---

## What changed

Piece: crease healing is switched off (`HEAL=1` in the environment switches
it back on). Everything else is as in iteration 12, bump included.

Framework, two fixes prompted by visible discontinuities on the thick
rhythmic layers near the centre:

- **Thickness profile had corners.** `frequency` joined the values at
  segment centres with straight lines, so thickness was continuous and
  wrapped correctly but its slope changed abruptly at every segment centre,
  with a sharp corner at the thickest point. It is now a smooth curve through
  the same values, flat at the busiest and quietest points.
- **Ragged outer edges.** On a derived (polyline) path, every point beyond
  an outward corner of the polyline shares the same nearest vertex, so
  "position along the path" stepped from vertex to vertex. Where thickness
  changes quickly along the path, each step became a visible notch in the
  outer edge. Each vertex now spreads a short stretch of position across its
  wedge, so position, and thickness with it, varies continuously.

Study aids added to the piece: `CLOSEUP="cx,cy,half"` renders a window to
`out/closeup.png`, and `LAYERS=n` stops after n layers.

## Why

To see iteration 12 with creases left to form. The fixes were needed because
the extreme thickness of iteration 11 exposed defects that milder variance
had hidden.

## Observed

- The fans' thick ends are rounded instead of pointed, and their outer
  edges are clean. A little roughness remains on the very steepest flanks.
- Without healing the rings are full of creases: chevron-like points run
  outward from the valleys beside each fan and from the two feet of the
  bump, and they persist to the canvas edge. The tightest dip sits between
  8 and 23 from layer 10 outward.
- The bump no longer fades into a broad lobe; its feet send two lines of
  kinks outward.
- Because the fixes slightly change every layer's shape, this iteration
  differs from 12 in more than healing alone.
