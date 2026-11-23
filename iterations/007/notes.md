---
iteration: 7
title: Creases detected and healed automatically
date: 2026-11-22
parents: [6]
---

## What changed

Framework:

- `dipRadius(curve)` measures how tight a loop's tightest inward dip is, as a
  radius of curvature (Infinity for no dips, near zero for a crease).
- `outline(form, {heal: r})` heals a contour: any inward dip tighter than
  radius `r` comes back as a smooth arc of radius `r`; bumps and gentler dips
  are untouched. It works by expanding `r` too far and pulling back by `r`.

Piece (otherwise identical to iteration 6, including the exaggerated first
variance layer): after each layer's next contour is derived, its tightest dip
is measured. If that is tighter than `HEAL = 160`, the contour is re-derived
with healing at that radius. So crease removal is off until a contour is
kinked enough, then switches itself on.

## Why

Creases (iteration 6) come from dips tightening by about 18 units of radius
per layer. The question was whether creases can be detected and removal
enabled only once a layer has developed them.

## Observed

- Healing first triggered at layer 7, the contour straight after the
  exaggerated variance layer, whose valleys measured radius 51.
- From then on it triggered at every layer: each step tightens the healed
  valleys from 160 to about 140, which is under the threshold again. Once
  on, it stays on, as predicted.
- The five radial lines of kinks from iteration 6 are gone. The valleys stay
  as smooth curves all the way out and the lobes are kept.

## A first attempt that did not work

With `HEAL = 40` the mechanism ran correctly (triggering from layer 8) but the
picture was nearly indistinguishable from iteration 6. A 40-unit arc at the
bottom of a shallow kink is only about 15 units long, so it still reads as a
point. The radius has to be large compared with the ring spacing for a valley
to look smooth; 160 does it.

## Cost

Healing takes two extra contour passes over a wider band. The render went
from about 25 seconds to about 2 minutes.
