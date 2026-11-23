---
iteration: 18
title: Crease healing back on
date: 2026-11-22
parents: [17]
borrows: [9, 11]
---

## What changed

Piece only: crease healing is on again (`HEAL=0` switches it off). The rule
is the one from iteration 9 with the fix from iteration 11: healing starts
when a contour's tightest dip falls below 20, begins at a small radius and
grows by 6 per ring up to 160. Everything else is as in iteration 17.

## Why

Iteration 17 still showed kinks running outward from the dots and bumps.

## Observed

- Healing switched on at ring 4 (radius 23) and reached its ceiling of 160
  at ring 27.
- The rings outside each dot and bump relax into smooth waves instead of
  carrying kinks to the edge. The outer third of the canvas is gently wavy
  lines.
- The dots and bumps themselves are unchanged; the humps over them fade
  within a few rings.
- The measured tightest dip alternates ring to ring (about 20 to 25 after a
  dotted ring, over 100 after a plain ring at full healing): each dotted
  ring adds fresh dips at the foot of its dots, and the following plain ring
  lets healing clear them.
- 39 rings reach the canvas corners. Rendering takes about 100 seconds with
  healing, against about 35 without.
