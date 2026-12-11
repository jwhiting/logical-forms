---
iteration: 27
title: A sheet of packed dishes, each grown with settings chosen at random
date: 2026-12-11
parents: [25]
borrows: [26]
piece: web/pack.html (browser, GPU), which calls growDish from examples/colonies-grown.ts
render: sheet-1.png at 6000 by 4000 pixels (sheet-1-3000.png is the same at half size; detail.png is a crop at full size)
---

## What changed

A large rectangular sheet, black, filled with circles packed at random:
a few large ones placed first, then a mix of sizes, then whatever still
fits in the room left over. 160 circles, radii from 55 to 760 units.

Each circle is a dish of colonies grown together as in iteration 25, in
dish b's colours, with its own settings chosen at random the way the
playground's "Surprise me" button chooses them: arrangement, number of
colonies, thickness, ring spacing, crease healing, gap between colonies,
starting size, and how many colonies are short-lived. The number of
colonies is scaled by the circle's area, so small circles hold one or two.

A dish can now have any radius (`radius` in `TUNE`), so a small circle is
a small dish with rings at the same scale as a large one's, not a large
dish shrunk. The dish's own rim and ground are left out; the sheet draws
a thin grey outline round each circle.

This piece exists only in the GPU version. The whole sheet grows in about
12 seconds; the CPU path would need an hour or more.

## Why

The settings sliders showed that stills at varied settings are more
attractive than the animation. A sheet shows many varieties at once.

## Observed

The big dishes read as crowded maps; the small ones as single eyes or
flowers. Colonies in small dishes often start off-centre and are cut by
the outline, which reads as rings passing behind the edge.

Run: `node web/serve.ts`, then open
`http://localhost:8377/web/pack.html?seed=1&min=55` (other seeds give
other sheets; `&post=name` saves it under `out/gpu/`).
