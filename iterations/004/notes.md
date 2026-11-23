---
iteration: 4
title: Real seed drawn; constant thickness with occasional variance layers
date: 2026-11-22
parents: [3]
---

## What changed

- **The seed is drawn.** The centre shape is now the actual seed (a sharp
  equilateral triangle, circumradius 45), and the first ring follows the
  contour of that drawn form expanded by 22. Iterations 1 to 3 drew a smaller
  decorative triangle (circumradius 30) that nothing was derived from.
- **Thickness is constant by default.** Every layer is 9 units thick all the
  way round. Iterations 1 to 3 gave every layer a sinusoidal thickness and a
  base that drifted from layer to layer; both are gone.
- **Occasional variance layers.** Layers with `i mod 9 = 6` (6, 15, 24, 33,
  42) undulate: base 12, swing of plus or minus 7, with 5, 3, 8, 4 and 11
  undulations respectively. These layers are uninterrupted.

Interruptions are as in iteration 3: render-only, rotating through
uninterrupted, rhythmic and regular.

## Why

The centre triangle misrepresented the origin of the piece, in a work whose
point is that every shape derives from another. And with every layer
modulated, no single layer's effect could be read; making variance rare lets
each one be seen as an event whose consequences travel outward.

## Observed

- Between variance layers the rings are evenly spaced and calm.
- Each variance layer shows as a ring that swells and thins, and the rings
  outside it carry its lobes, softening with distance. The lobes of
  successive variance layers stack: the 3-lobed layer 15 bends rings that
  already carry the 5 lobes of layer 6.
- The dark gap between seed and first ring is narrower than before, as
  expected with the larger, real seed.
