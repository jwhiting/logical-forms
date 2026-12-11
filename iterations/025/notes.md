---
iteration: 25
title: Colonies grown together, each ring derived from the hemmed-in shape
date: 2026-12-11
parents: [24]
piece: examples/colonies-grown.ts (MODE=together)
render: a-together.png, b-together.png (three-rules.png shows iterations 23, 24 and 25 side by side on dish a)
---

## What changed

As iteration 24, but each new ring is derived from the colony's shape as
actually hemmed in, not from the shape it would have had alone. Where a
colony is blocked its edge stops; where it is free it carries on; and its
later rings start from that combined outline, so growth flows round
obstacles and into free ground.

Rings stop a little inside the colony's ground where it is hemmed in, so
the ground colour shows as a thin margin along every border.

## Why

This is the "true" version asked for: colonies that affect each other as
they grow.

## Observed

- On dish a the result is close to iteration 24. Where a colony runs into
  a neighbour head-on, cutting its rings and stalling its growth give the
  same picture; the two rules only differ where growth has to go round
  something.
- The differences are at the edges of territories: colonies spread
  sideways along a border into free ground, where in 24 that ground went
  to whichever alone-grown ring happened to cross it. The pink and peach
  colonies on the left differ most.
- The green colony flows round the small colony at right and closes
  behind it.
- Borders are still stepped, for the same reason as in 24.
- It is also faster than 24 (168 seconds against 267), because blocked
  colonies stop early instead of growing through their neighbours.
- Dish b (dark, seven colonies, added afterwards) shows the rule better
  than dish a: the two small colonies are fully wrapped by their larger
  neighbours, and the neon colony in the middle is hemmed in on every side
  and stops early while the outer ones run on to the wall.
