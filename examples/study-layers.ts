// A compositional study: four styles from the explorations sheet, layered
// from the centre outward, each layer following the expanded contour of the
// one inside it. Colour tells the layers apart.
//
//   flower    (red)   a circle with five bumps, and its contours going inward
//   keystone  (gold)  thick fans of short blocks, over the flower's petals
//   necklace  (blue)  beads, largest over the valleys between petals
//   sunburst  (ink)   radial bars, longest over the petals
//
// The whole thing has five-fold symmetry, with one petal pointing right so
// that "position round the loop" lines up with the petals on every layer.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Form, Layer, Pattern } from '../src/index.ts';
import {
  circle, bump, fill, stroke, rhythm, frequency, union, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const HALF = 290;
const CELL = 0.75;
const origin: [number, number] = [0, 0];
const N = 5; // petals
const TAU = Math.PI * 2;

const ink = '#1d1f27';
const red = '#d1495b';
const gold = '#e09f3e';
const blue = '#1982c4';

/** The first of a pattern's segments that is shortest (or longest). */
const pick = (p: Pattern, shortest: boolean) => p.reduce((a, b) => ((shortest ? b[1] < a[1] : b[1] > a[1]) ? b : a));
const centreOf = (seg: [number, number]) => seg[0] + seg[1] / 2;

// ---- flower ---------------------------------------------------------------
const petals = bump(circle(60), { at: Array.from({ length: N }, (_, k) => (k * 360) / N), radius: 26, origin });
const flower = stroke(petals, { width: 10 });
const inside = union(
  ...[-16, -27, -38, -49].flatMap((d) =>
    outline(fill(petals), { expand: d, cell: CELL, origin }).map((c) => stroke(c, { width: 4 })),
  ),
);

// ---- keystone -------------------------------------------------------------
// Fans of short blocks over the petals. Thick parts go where the path curves
// outward: there the blocks fan apart. In a hollow they would converge and
// cross (a first version put them in the valleys and showed exactly that).
const kPath = outline(flower, { expand: 20, cell: CELL, origin, heal: 20 })[0];
const kShape = { cycles: N, steps: 8, ratio: 5, gap: 1.5 };
const kPattern = rhythm({ ...kShape, phase: -centreOf(pick(rhythm(kShape), true)) });
const kBusy = frequency(kPattern);
const keystone = stroke(kPath, {
  width: (u) => 7 + 34 * Math.pow(kBusy(u), 1.2),
  variance: 'outward',
  dashes: { pattern: kPattern, affectsContour: false },
});

// ---- necklace -------------------------------------------------------------
// Beads, largest over the valleys, which they help fill. Each bead has one thickness along its whole
// length so its round ends fit it exactly; the contour passed outward uses a
// smooth version of the same thickness.
const nPath = outline(keystone, { expand: 14, cell: CELL, origin, heal: 30 })[0];
const nUnit = 360 / nPath.length; // degrees per world unit
const nShape = { cycles: N, steps: 4, ratio: 4, gap: 7 * nUnit };
const nPattern = rhythm({ ...nShape, phase: 180 / N - centreOf(pick(rhythm(nShape), false)) });
const nBusy = frequency(nPattern);
const nSmooth = (u: number) => 10 + 20 * (1 - nBusy(u));
const beadWidth = nPattern.map((seg) => Math.min(seg[1] / nUnit, nSmooth((((centreOf(seg) / 360) % 1) + 1) % 1)));
const nStart = nPattern[0][0];
const nStepped = (u: number) => {
  const a = (((u * 360 - nStart) % 360) + 360) % 360;
  let k = nPattern.length - 1;
  while (k > 0 && nPattern[k][0] - nStart > a) k--;
  return beadWidth[k];
};
const necklace = stroke(nPath, { width: nStepped, variance: 'outward', dashes: { pattern: nPattern }, cap: 'round' });
const necklaceEnvelope = stroke(nPath, { width: nSmooth, variance: 'outward' });

// ---- sunburst -------------------------------------------------------------
// Radial bars standing on the necklace's contour, longest over the petals.
const sPath = outline(necklaceEnvelope, { expand: 14, cell: CELL, origin, heal: 60 })[0];
const sunburst = stroke(sPath, {
  width: (u) => 22 + 64 * Math.pow(0.5 + 0.5 * Math.cos(u * N * TAU), 2),
  variance: 'outward',
  dashes: { count: 120, gap: 1.25, phase: 0.6, affectsContour: false },
});
const rim = union(
  ...outline(sunburst, { expand: 12, cell: CELL, origin, heal: 30 }).map((c) => stroke(c, { width: 4 })),
);

const layers: Layer[] = [
  { form: rim, color: red },
  { form: sunburst, color: ink },
  { form: necklace, color: blue },
  { form: keystone, color: gold },
  { form: flower, color: red },
  { form: inside, color: red, opacity: 0.55 },
];

const view = { x0: -HALF, y0: -HALF, x1: HALF, y1: HALF };
const background = '#f4f1ea';
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/study-layers.png', import.meta.url), renderPNG(layers, { view, width: 1400, background }));
writeFileSync(new URL('../out/study-layers.svg', import.meta.url), renderSVG(layers, { view, cell: CELL, background }));
console.log('wrote out/study-layers.png and out/study-layers.svg');
