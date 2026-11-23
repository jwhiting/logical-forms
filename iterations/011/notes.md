---
iteration: 11
title: Extreme thickness where interruptions are frequent
date: 2026-11-22
parents: [10]
---

## What changed

Piece only.

- On rhythmic layers thickness is now `9 + 38 * frequency^2` (it was
  `9 + 16 * frequency^1.5`). The band still starts at 9 units where segments
  are longest but reaches 47 where they are shortest, more than two ordinary
  ring steps. Squaring keeps the long-segment stretches thin so the swelling
  is concentrated at the busy parts.
- A fix to the healing rule from iteration 9. When healing triggered on a
  contour whose predecessor had no dips at all, "heal to the previous
  radius" meant jumping straight to the 160 ceiling. Healing now starts at
  most just above the trigger (26) and grows from there.

## Why

To see the link between interruption frequency and thickness pushed to an
extreme.

## Observed

- The busy stretches become fans of tall wedge-shaped blocks, like keystones
  or piano keys, while the quiet stretches stay as thin lines.
- Each fan pushes every later ring outward, so the piece is no longer
  round: the rings are lumpy and off-centre, with large lobes that persist
  to the canvas edge.
- Healing triggered at layer 2 (a dip of radius 19 beside the first fan) and
  grew from 26 to the ceiling of 160 by layer 25.
- 38 layers reach the canvas edge (40 in iteration 10).
