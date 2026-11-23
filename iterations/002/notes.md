---
iteration: 2
title: Interruptions may be render-only; a mix of both kinds
date: 2026-11-22
parents: [1]
---

## What changed

An interruption now carries a choice, `affectsContour`. When false the form
is drawn with its gaps but carries its uninterrupted self as an `envelope`,
and contours are derived from the envelope.

The piece mixes three kinds of layer:

- `i mod 5 = 3`: `3 + i` round-capped segments. These shape the contour when
  `i mod 10 = 3` and are render-only otherwise.
- `i mod 5 = 0` (i > 0): 5 to 7 segments with 14 degree gaps, render-only,
  alternating round and butt caps.
- The rest are uninterrupted.

The gallery gained two tiles: a half donut with its expanded contour both ways
(a half-donut outline versus two full circles).

## Why

The question was whether the contour round a half donut is itself a half donut
or a circle. It is a decision, so it became a per-form option rather than a
fixed behaviour.

## Observed

Render-only layers read as broken rings floating in an otherwise smooth flow;
contour-shaping layers still produce the capsule chains from iteration 1. The
two textures sit together well.
