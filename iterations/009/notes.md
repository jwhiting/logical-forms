---
iteration: 9
title: Healing radius starts small and grows gradually
date: 2026-11-22
parents: [8]
---

## What changed

Piece only. In iteration 8 healing triggered at dip radius 20 and then healed
straight to radius 160, so the contour at layer 10 jumped outward in the
valleys relative to layer 9: a visible discontinuity. The 160 was a carry-over
from iteration 7 and was never justified for a trigger at 20.

Now:

- Trigger is unchanged (`TRIGGER = 20`).
- The first healed contour is healed only to the dip radius the contour
  before it had (25 here), so it undoes one step of tightening and no more.
- After that the healing radius grows by `HEAL_GROWTH = 6` per layer, up to
  `HEAL_MAX = 160`.

## Why

Healing to a small radius is continuous with the previous layer but still
reads as a point; healing to a large radius looks smooth but cannot be
reached in one step without a jump. Growing the radius gradually gets from
one to the other.

## Observed

- Healing switched on at layer 10 with radius 25, and reached 160 at layer 33.
- No jump at layer 10: the gap between layers 9 and 10 is even.
- The valleys still read as soft points through roughly layers 10 to 18,
  while the healing radius is under about 70, and then open into smooth
  curves further out. So this iteration has a band where the crease is
  visible but held, followed by a gradual release, where iteration 8 had an
  abrupt fix and iteration 6 had creases all the way out.
- The later variance layers (15, 24, 33, 42) were not visibly affected.
