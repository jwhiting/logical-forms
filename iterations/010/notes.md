---
iteration: 10
title: Circle seed; every layer varies, thickest where interruptions are frequent
date: 2026-11-22
parents: [9]
---

## What changed

Framework:

- `frequency(pattern)` reports how frequent a pattern's interruptions are at
  each point round the loop: 0 where segments are longest, 1 where shortest.
  It can drive a thickness function.
- Round caps now work with outward-only variance (the cap disc is shifted
  outward to span the off-centre band). Iteration 5 noted this as a
  limitation.

Piece:

- **Seed** is a circle of radius 40, drawn; the first ring follows its
  contour expanded by 22. Iterations 1 to 9 started from a triangle.
- **Every layer varies in thickness**, outward only (as in iteration 5).
  The exaggerated study layer of iterations 6 to 9 is gone.
  - Rhythmic layers (`i mod 3 = 1`): thickness is
    `9 + 16 * frequency^1.5`, so the band is 9 units where segments are
    longest and 25 where they are shortest. Butt caps, so short segments show
    as tall blocks instead of collapsing to dots.
  - Regular layers (`i mod 3 = 2`) and uninterrupted layers
    (`i mod 3 = 0`): a gentle swell from 9 to 15 units with `3 + (i mod 7)`
    undulations. Regular layers have round caps.
- Interruptions are render-only and patterned as in iteration 3. The gradual
  crease healing of iteration 9 is in place, unchanged.

## Why

The sharp triangle against organic rings was not the effect wanted for now.
Thickness variance on every layer returns (iterations 1 to 3 had it), and
tying it to interruption frequency links the two kinds of variation instead
of letting them run independently.

## Observed

- Starting from a circle, all the irregularity comes from the layers'
  own variance; the piece reads as an organic, slightly wobbling growth.
- On rhythmic layers the clusters of short segments become runs of thick
  blocks, like brickwork or piano keys, and those thick runs push the later
  rings outward into lobes.
- Healing never triggered. The tightest dips sat between 24 and 55 from
  layer 5 outward, never reaching the trigger of 20. Soft points are visible
  in places; with many gentle variance layers the dips keep being refreshed
  instead of tightening steadily the way one exaggerated layer's did.
- 40 layers reach the canvas edge (44 in iteration 9), since layers are
  thicker on average.
