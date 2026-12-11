---
iteration: 23
title: Colonies on a dish, cut along borders fixed in advance
date: 2026-12-11
parents: [22]
piece: examples/colonies.ts
render: a.png, b.png, c.png, d.png, e.png (sheet.png shows all five)
---

## What changed

A new piece built on iteration 22's kit. Several layered compositions
("colonies") start at scattered points on a round dish. Each has a random
sequence of styles from the kit, its own ground colour and inks from one of
fourteen colour schemes. Five dishes, each with its own agar colour.

The rule for where colonies stop: the dish is divided in advance by
distance from each starting point, less a head start per colony. Each
colony grows as if it were alone and is then cut along that division, with
a gap of bare dish left between neighbours and at the wall. Some colonies
are short-lived and stay small; a small colony holds only its own
footprint and the others flow past it at the same gap.

Proportions are smaller than in iteration 22 (thinner rings on a dish
1440 units across).

## Why

To take the layered compositions from single figures to a field of them
that meet and stop, like colonies on a petri dish.

## Observed

- It reads as a dish of colonies at a glance, and the per-colony ground
  colours make each territory distinct.
- **The borders are straight** (or so slightly curved they look straight).
  This was not wanted: straight borders imply colonies expanding as
  circles at constant speed, but these colonies are irregular. The
  division ignores the colonies' actual shapes entirely.
- Rings are cut off at the border instead of responding to it.
- b and e were rendered at 2200 pixels and scaled down here; a, c and d
  at 1100. The first attempt at a, c and d ran over 15 minutes without
  finishing because the footprint test searched without limit at every
  pixel; with the search limited they take about two minutes.
