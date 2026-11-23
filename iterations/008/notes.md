---
iteration: 8
title: Healing triggers only at an actual crease, then stays on
date: 2026-11-22
parents: [7]
---

## What changed

Piece only. Iteration 7 used one number (160) both as the test for "kinked
enough" and as the radius to heal to, so healing fired at layer 7, straight
after the exaggerated variance layer, whose valleys were smooth (radius 51)
but tighter than 160. That layer had no crease.

The two are now separate:

- `TRIGGER = 20`: healing switches on when a contour's tightest dip reaches
  this radius, about one ring step, meaning a crease has formed or will on
  the next step.
- `HEAL = 160`: once on, healing stays on and smooths every later contour's
  dips back to this radius.

## Why

The expectation was that crease removal would kick in some layers out, where
a crease actually develops, not immediately after the variance layer.

## Observed

Tightest dip per contour after the variance layer (layer 6):

| Layer | 7 | 8 | 9 | 10 | 11 onward |
|-------|---|---|---|----|-----------|
| Radius | 51 | 36 | 25 | 18 | about 140 |

- The valleys tighten by 10 to 15 units per layer, slightly less than the
  18-unit ring step.
- Healing switched on at layer 10 (radius 18) and stayed on.
- The overall picture is almost the same as iteration 7. The difference is
  confined to layers 7 to 9, whose valleys are visibly tighter here; from
  layer 10 outward the two iterations nearly coincide, because healing to a
  given radius lands on much the same contour whether it is applied at every
  step or only once the dips have tightened.
