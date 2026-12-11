// A second reference sheet: what the same few mechanics can produce when
// pushed in different directions. One idea per tile, four per row.
//
//  1 necklace          segment lengths in a rhythm, thick where they are long
//  2 gear              thickness that switches between two values, outward only
//  3 crescent ring     thickness swelling once round the loop, with its contour
//  4 square ripples    a sharp square whose expanded contours round off
//  5 two becoming one  two discs whose expanded contours merge
//  6 moon              one disc subtracted from another, with its contour
//  7 lens              the overlap of two discs, wrapped in dashed contours
//  8 flower            a circle with five bumps, and its contours
//  9 three islands     three segments whose gaps shape the contours round them
// 10 sunburst          very thick, very short segments: radial bars
// 11 keystone triangle a rounded triangle, thick where interruptions are frequent
// 12 pinwheel          plain dashed rings, each turned a little from the last

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import {
  circle, regularPolygon, bump, fill, stroke, swell, rhythm, frequency, union, intersect, subtract,
  translate, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const ink = '#1d1f27';
const red = '#d1495b';
const blue = '#1982c4';
const gold = '#e09f3e';
type Part = { form: Form; color: string };

/** Lines following the contours of a form at each of the given distances. */
const rings = (form: Form, distances: number[], width: number, extra: object = {}): Form =>
  union(
    ...distances.flatMap((d) =>
      outline(form, { expand: d, cell: 0.5, outer: false }).map((c: Curve) => stroke(c, { width, ...extra })),
    ),
  );

// 1 necklace
const necklacePattern = rhythm({ cycles: 1, steps: 7, ratio: 5, gap: 6, phase: 100 });
const necklaceBusy = frequency(necklacePattern);
const necklace = stroke(circle(88), {
  width: (u) => 12 + 26 * (1 - necklaceBusy(u)),
  dashes: { pattern: necklacePattern },
  cap: 'round',
});

// 2 gear
const gear = stroke(circle(62), {
  width: (u) => 26 + 24 * Math.min(1, Math.max(0, 0.5 + 3 * Math.sin(u * 14 * Math.PI * 2))),
  variance: 'outward',
});

// 3 crescent ring
const crescent = stroke(circle(72), { width: swell({ base: 3, amp: 52, cycles: 1, phase: 200 }) });

// 4 square ripples
const square = fill(regularPolygon(4, 42, 45));

// 5 two becoming one
const pair = union(fill(circle(20, -52, 0)), fill(circle(20, 52, 0)));

// 6 moon
const moon = subtract(fill(circle(88)), fill(circle(78, 38, 22)));

// 7 lens
const lens = intersect(fill(circle(95, -55, 0)), fill(circle(95, 55, 0)));

// 8 flower
const petals = bump(circle(52), { at: [18, 90, 162, 234, 306], radius: 24 });
const flower = stroke(petals, { width: 9 });

// 9 three islands
const islands = stroke(circle(58), { width: 24, dashes: { count: 3, gap: 44, phase: 22 }, cap: 'round' });

// 10 sunburst
const sunburst = stroke(circle(72), {
  width: (u) => 28 + 70 * Math.pow(0.5 + 0.5 * Math.sin(u * 5 * Math.PI * 2), 2),
  dashes: { count: 60, gap: 2.6 },
});

// 11 keystone triangle
const roundedTri = outline(fill(regularPolygon(3, 58)), { expand: 22, cell: 0.5 })[0];
const triPattern = rhythm({ cycles: 3, steps: 6, ratio: 9, gap: 3, phase: 60 });
const triBusy = frequency(triPattern);
const keystone = stroke(roundedTri, {
  width: (u) => 7 + 34 * Math.pow(triBusy(u), 2),
  variance: 'outward',
  dashes: { pattern: triPattern },
});

// 12 pinwheel
const pinwheel = (from: number, to: number): Form =>
  union(
    ...Array.from({ length: to - from }, (_, k) => {
      const j = from + k;
      return stroke(circle(22 + j * 15), { width: 9, dashes: { count: 7, gap: 18, phase: j * 11 }, cap: 'round' });
    }),
  );

const tiles: Part[][] = [
  [{ form: necklace, color: ink }],
  [{ form: gear, color: ink }],
  [{ form: crescent, color: ink }, { form: rings(crescent, [10], 4), color: red }],
  [{ form: rings(square, [12, 24, 36, 48, 60, 72], 5), color: blue }, { form: square, color: ink }],
  [{ form: rings(pair, [12, 24, 36, 48, 60], 5), color: red }, { form: pair, color: ink }],
  [{ form: moon, color: ink }, { form: rings(moon, [12, 24], 4), color: gold }],
  [
    { form: lens, color: ink },
    { form: rings(lens, [14], 7, { dashes: { count: 12, gap: 9 }, cap: 'round' }), color: red },
    { form: rings(lens, [32], 7, { dashes: { count: 20, gap: 6, phase: 5 }, cap: 'round' }), color: blue },
  ],
  [{ form: flower, color: ink }, { form: rings(flower, [11, 22, 33], 4), color: red }],
  [{ form: islands, color: ink }, { form: rings(islands, [9, 20, 31, 42], 4), color: blue }],
  [{ form: sunburst, color: ink }],
  [{ form: keystone, color: ink }],
  [{ form: pinwheel(0, 3), color: ink }, { form: pinwheel(3, 5), color: red }, { form: pinwheel(5, 7), color: blue }],
];

const cols = 4;
const tile = 290;
const rows = Math.ceil(tiles.length / cols);
const layers: Layer[] = [];
tiles.forEach((parts, i) => {
  const dx = ((i % cols) + 0.5) * tile;
  const dy = (rows - Math.floor(i / cols) - 0.5) * tile;
  for (const p of parts) layers.push({ form: translate(p.form, dx, dy), color: p.color });
});

const view = { x0: 0, y0: 0, x1: cols * tile, y1: rows * tile };
const background = '#f4f1ea';
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/explorations.png', import.meta.url), renderPNG(layers, { view, width: 1600, background }));
writeFileSync(new URL('../out/explorations.svg', import.meta.url), renderSVG(layers, { view, cell: 0.75, background }));
console.log('wrote out/explorations.png and out/explorations.svg');
