---
iteration: 26
title: Colonies animated: a 15-second loop of dish b grown together
date: 2026-12-11
parents: [25]
borrows: [18]
piece: examples/colonies-grown.ts (MODE=together PICK=b), driven by examples/animate.ts
render: dish-b-1100.mp4 at 1100 pixels, dish-b.mp4 at 550 (frames.png shows four frames a quarter-loop apart)
---

## What changed

Dish b, grown together as in iteration 25, as a looping movie: 360 frames,
24 per second, 550 pixels. Every frame is a whole dish grown from scratch
with slightly different settings. Over the loop:

- each colony's starting point travels once round its own small circle
  (25 to 45 units across), each setting off in a different direction;
- patterns (fans, beads, bars, bumps, pinwheel dashes) travel round their
  rings by exactly one repeat of the pattern;
- each layer's thickness swells and shrinks by 20 to 45 percent, each on
  its own timing.

Each colony's sequence of styles is planned in advance from a nominal
size, so it is the same in every frame; only continuous settings change.

The idea of animating by re-rendering the piece per frame with a time
input comes from the nested-rings animation test made after iteration 18.

Made possible by a speed-up done first (not an iteration): tracing and
drawing skip areas far from any edge, and the tracing grid is matched to
the image size. A dish went from 155 seconds to 13 at this size, and the
whole movie took about 11 minutes with eight frames rendering at once.

## Why

To see the colonies move: starting points drifting and ring settings
evolving over time.

## Observed

- The loop closes without a visible seam by measurement: the change from
  the last frame back to the first is the same size as between any two
  neighbouring frames. Nothing plays in reverse; the only motion that goes
  out and comes back is the thickness breathing.
- Motion is mostly smooth by measurement: the change between neighbouring
  frames is steady, with the largest steps about 1.7 times the typical
  one. Those are the expected small jumps, from a ring gaining or losing a
  bead or a border shifting by one ring's width.
- Borders between colonies shift continuously as starting points move and
  thicknesses change, since territory depends on who arrives first.
- Not judged by eye by the author of these notes; the measurements above
  are of frame differences only.
- A second render at 1100 pixels (dish-b-1100.mp4, 2026-12-11) used the same
  code and took about 50 minutes. It is not the 550 movie enlarged: the
  finer tracing grid shifts contours slightly, so details differ. Its loop
  join and frame-to-frame change measure the same way as the smaller one.
