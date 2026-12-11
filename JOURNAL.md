# Journal

The story of the work in order. One entry per iteration, newest last. Each
entry is a short summary; the full record is in `iterations/NNN/notes.md`.

## 2026-11-22

**Starting point.** The vision: shapes held as logic, not polygons. A circle
becomes a donut, a donut gets gaps (square or round ended), its thickness can
vary round the loop, and any shape's outline can be expanded into a new
shape. A framework was built for that (paths, shapes, outline tracing, PNG
and SVG export) with a gallery of the basic shapes.

**1. Nested expanded contours.** First piece: rings nested outward from a
triangle, each following the expanded outline of the last. Gaps in a ring
shaped the outline of the next.

**2. Render-only interruptions.** Gaps became a per-ring choice: shape the
next outline, or only be drawn. A mix of both.

**3. All contours uninterrupted.** Every gap is drawn only. Two kinds of
gap pattern: regular, and rhythmic (segments going long, shorter, very
short, then back out to long). The numbered-iteration record was set up
here.

**4. Real seed.** The centre shape shown until now was decorative and not
what the rings derived from; that was a mistake. The real seed is drawn from
here on. Thickness became constant, with only occasional varying rings.

**5. Outward-only thickness.** Thickness variance pushes only the outer
edge; the inner edge stays parallel to the ring before.

**6. Crease study.** One varying ring exaggerated to show how creases form:
expanding outward rounds off bumps but tightens dips until they kink, and a
kink never recovers.

**7 to 9. Crease healing.** Creases are measured and healed automatically.
Three attempts to get it right: 7 healed too early, 8 triggered at the right
moment but jumped to full strength and left a visible break, 9 starts gently
and grows a little each ring.

**10. Circle seed.** Started from a circle. Every ring varies in thickness,
most where its interruptions are most frequent.

**11. Extreme thickness.** The same link pushed much further: fans of tall
wedge-shaped blocks, lumpy off-centre rings.

**12. A bump.** One ring's path takes a semicircular detour; later rings
wrap over it.

**13. Healing off.** Creases left to form. Two smoothness defects in
thickness were fixed. (A third, a wrap bug, was missed here and wrongly
reported as fine; it was found in 15.)

**14. Geometric regularity.** One rule for every ring: two dense regions
opposite each other, subtly thicker, turned 30 degrees per ring. Six bumps
on the tenth ring.

**15. Stronger and rounder.** More thickness, round-ended segments. Round
ends forced the dense regions to use fewer, longer segments (beads, not
dashes). The thickness wrap bug present since 10 was found and fixed.

**16. Apex dot.** The shortest segment of each dense region became a dot
twice the size. Striking, but every ring now disturbed the next and the
piece lost its integrity.

**17. Plain rings between.** Dotted rings alternate with plain lines, and
the dot's thickness became a smooth bell instead of a near-step. The piece
holds together again; the dots form two spiral arms.

**18. Healing back on.** The remaining kinks relax into smooth waves.

## 2026-11-27

**Animation.** Not an iteration. The piece gained a time input and a script
that renders frames into a movie. A 3-second test animates the turn per
dotted ring.

## 2026-12-10

**19. Explorations sheet.** A new line of work, apart from the nested
rings: twelve small studies of what the mechanics can do. Four were picked
out: flower, sunburst, keystone, necklace.

**20. Layered study.** Those four layered into one five-fold figure, a
colour per style. Lesson: thick parts must sit where the path curves
outward, or they cross.

**21. A set of five.** The layered study became a kit of styles that stack
in any order. Five compositions, several deliberately lopsided. Whatever is
innermost sets the outline everything else inherits.

**22. Pinwheel and palettes.** The pinwheel joined the kit as a sixth
style, and each of five new compositions got its own palette (Bauhaus,
woodblock, neon, mid-century, desert). The pinwheel acts as a calm field
that carries a shape outward unchanged.

## 2026-12-11

**23. Colonies on a dish.** Several compositions start at scattered points
on a round dish, each with its own ground colour, and stop where they meet
with a gap between. Five dishes. Borders were fixed in advance by distance
and came out straight, which was not wanted.

**24. Borders by arrival.** All colonies advance together, one layer per
tick, and ground goes to whichever colony's rings get there first. Borders
became organic, though stepped. Rings still cut off.

**25. Grown together.** Each ring is derived from the colony's shape as
hemmed in, so growth stalls where blocked and flows round obstacles. Close
to 24 where colonies meet head-on; different where growth goes round
things.

**Speed-up.** Not an iteration. Tracing and drawing now skip areas far from
any edge; a dish went from 155 seconds to 41, or 13 at half size.

**26. Colonies animated.** A 15-second loop of dish b grown together:
starting points circle, patterns travel round their rings, thicknesses
breathe. Every frame is a whole dish grown from scratch.

**GPU version (2026-12-11).** Not an iteration. The dishes can now be grown
and drawn in a browser with the GPU doing the field work (`src/gpu.ts`,
`web/`). A dish at 1100 pixels takes about 2 seconds against 40 on the CPU.
The nearest-point search, three quarters of the CPU time, became "every
segment stamps its id on the grid, then ids spread outward" (jump flooding).
Contours are still traced on the CPU from grids read back from the GPU, and
that read-back is now the largest remaining cost. Pictures match the CPU's
in composition but not pixel for pixel: contour points are placed by
straight interpolation and thickness and gaps come from 4096-entry tables.
The CPU path is unchanged and still pixel-identical to iteration 25.

**Sliders (2026-12-11).** The browser page is now a playground: sliders for
arrangement, number of colonies, thickness, spacing, crease healing, gap,
time and more, with deliberately extreme ends, plus style on/off switches.
The dish's constants became settings (`TUNE` in `examples/colonies-grown.ts`)
whose defaults reproduce the recorded dishes. A style that cannot fit at
extreme settings falls back to a plain line. The GPU now also flags which
grid tiles a contour passes through, so tracing looks only at those: about
1.5 seconds a dish at 1100 pixels. Fewer, larger GPU passes were tried and
measured slower, so they were dropped.

**27. A sheet of packed dishes.** A 6000 by 4000 pixel black sheet of 160
circles packed at random, each a dish in dish b's colours grown with its
own randomly chosen settings, outlined in grey. Dishes can now have any
radius. GPU only: the whole sheet grows in about 12 seconds.

## Where things stand

Three lines of work. The nested-rings piece is at iteration 18, the
layered compositions at 22, the colonies at 26. Nothing is in progress.

Colony renders use 1100 pixels as the working size.

Known rough edges:

- In close-up, the outer edge of a band shows slight stair-stepping where
  thickness tapers quickly.
- A round cap can be slightly fatter than the band beside it where thickness
  is changing.
- Speed (2026-12-11): tracing and drawing now skip areas far from any edge.
  A dish of colonies grown together takes about 40 seconds at 1100 pixels
  and 13 seconds at 550 (it was 155). Forms whose thickness jumps abruptly
  are flagged and sampled in full.
- Colony borders are stepped, because ground is claimed a whole ring at a
  time.
