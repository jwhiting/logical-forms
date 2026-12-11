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

## Where things stand

Two lines of work. The nested-rings piece is at iteration 18. The layered
compositions are at iteration 22.

**In progress (2026-12-10): colonies on a dish.** Not yet recorded as
iterations. Several compositions start at different points on a round dish
and stop where they meet, leaving a gap; each has its own ground colour.

- `examples/colonies.ts`: first version. Each colony grows alone and is cut
  along a border fixed in advance, so borders come out straight. Five
  dishes (`PICK=a..e`). Dishes b and e are rendered in `out/`; a, c and d
  were stopped before finishing and need re-running (a slow distance
  search in them has since been fixed in the code).
- `examples/colonies-grown.ts`: colonies grown together one ring per tick,
  with `MODE=straight`, `MODE=arrival` or `MODE=together`. Only
  `MODE=together PICK=a` has been run, as a low-resolution test
  (`out/colonies-a-together.png`, 166 seconds); it works and gives organic
  borders.

Still to do: re-render dishes a, c, d of the first version; render dish a
in all three modes (1100 pixels is the agreed working size; it is now the default); then record them as
iteration 23 (straight borders), 24 (borders by arrival) and 25 (grown
together), one image per rule.

Known rough edges:

- In close-up, the outer edge of a band shows slight stair-stepping where
  thickness tapers quickly.
- A round cap can be slightly fatter than the band beside it where thickness
  is changing.
- Rendering with healing is slow (about 100 seconds).
