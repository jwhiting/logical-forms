// A set of five compositions from one kit of layer styles. Each composition
// is a seed path and a list of layers, applied from the centre outward; every
// layer follows the expanded contour of the layer inside it.
//
// The styles:
//   flower    bumps added to the path
//   keystone  fans of short blocks, thick where interruptions are frequent
//   necklace  beads whose sizes rise and fall round the loop
//   sunburst  radial bars of varying length
//   pinwheel  several plain dashed rings, each turned a little from the last
//   line      a plain line
//
// Each composition has its own palette: a background and a colour per style
// (the pinwheel takes two, alternating ring by ring).
//
// The compositions differ in the order of the styles and in their
// parameters. Several are deliberately lopsided: a style with one cycle
// round the loop is heavy on one side, and every later layer inherits that.
//
//   node examples/study-set.ts        renders all five
//   PICK=c node examples/study-set.ts renders one

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import type { Spec } from './kit.ts';
import { make, reachOf, largest, settings } from './kit.ts';
import {
  circle, regularPolygon, fill, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const origin: [number, number] = [0, 0];
const CELL = settings.cell;
interface Palette {
  name: string;
  background: string;
  centre: string;
  flower: string;
  keystone: string;
  necklace: string;
  sunburst: string;
  line: string;
  pinwheel: [string, string];
}

const PALETTES: Record<string, Palette> = {
  // Primary red, blue and yellow with black on warm paper.
  bauhaus: {
    name: 'Bauhaus primaries', background: '#f2e9d8', centre: '#1a1a1a',
    flower: '#d62828', keystone: '#f6aa1c', necklace: '#1d4e89', sunburst: '#1a1a1a', line: '#1a1a1a',
    pinwheel: ['#d62828', '#1d4e89'],
  },
  // Indigo and vermilion with ochre, after Japanese woodblock prints.
  woodblock: {
    name: 'Woodblock indigo and vermilion', background: '#f1e6d0', centre: '#264653',
    flower: '#e76f51', keystone: '#e9c46a', necklace: '#2a9d8f', sunburst: '#264653', line: '#264653',
    pinwheel: ['#e76f51', '#f4a261'],
  },
  // Neon on deep violet.
  neon: {
    name: 'Neon on midnight', background: '#14122b', centre: '#f6f1ff',
    flower: '#ff3caa', keystone: '#f9c80e', necklace: '#2de2e6', sunburst: '#9d4edd', line: '#f6f1ff',
    pinwheel: ['#ff6c11', '#ff3caa'],
  },
  // Teal, mustard and burnt orange.
  midcentury: {
    name: 'Mid-century modern', background: '#efe6d5', centre: '#3d2c2e',
    flower: '#c8553d', keystone: '#d9a441', necklace: '#2b7a78', sunburst: '#3d2c2e', line: '#6b705c',
    pinwheel: ['#2b7a78', '#c8553d'],
  },
  // Terracotta, sage and dusty blue.
  desert: {
    name: 'Desert terracotta and sage', background: '#f3e9dc', centre: '#5e3023',
    flower: '#577590', keystone: '#c1440e', necklace: '#8a9a5b', sunburst: '#5e3023', line: '#5e3023',
    pinwheel: ['#dda15e', '#577590'],
  },
};

interface Composition {
  layers: Layer[];
  palette: Palette;
}

function compose(palette: Palette, seed: Curve, specs: Spec[], centre?: Form): Composition {
  const layers: Layer[] = centre ? [{ form: centre, color: palette.centre }] : [];
  let path = seed;
  specs.forEach((spec, i) => {
    const { drawn, next } = make(spec, path);
    (Array.isArray(drawn) ? drawn : [drawn]).forEach((form, j) => {
      const c = palette[spec.kind];
      layers.unshift({ form, color: typeof c === 'string' ? c : c[j % c.length] });
    });
    const following = specs[i + 1];
    if (!following) return;
    // Thick layers need a path with no tight hollows, or their blocks and
    // bars converge and cross. Heal to a little more than the layer's reach.
    const heal = Math.max(18, 1.25 * reachOf(following));
    const found = outline(next, { expand: spec.gap ?? 12, cell: CELL, origin, heal });
    path = largest(found) as unknown as Curve;
  });
  return { layers, palette };
}

const even = (n: number, start = 0) => Array.from({ length: n }, (_, k) => start + (k * 360) / n);
const roundedTriangle = outline(fill(regularPolygon(3, 44)), { expand: 18, cell: 0.5, origin })[0];

const roundedSquare = outline(fill(regularPolygon(4, 40, 45)), { expand: 14, cell: 0.5, origin })[0];

const set: Record<string, () => Composition> = {
  // A. Pinwheel at the heart, then four-fold fans, a one-cycle necklace and a four-fold burst.
  a: () =>
    compose(PALETTES.bauhaus, circle(28), [
      { kind: 'pinwheel', rings: 3, count: 5, turn: 16 },
      { kind: 'keystone', cycles: 4, steps: 8, ratio: 5, amp: 30, phase: 45 },
      { kind: 'necklace', cycles: 1, steps: 10, ratio: 7, min: 8, max: 36, phase: 300 },
      { kind: 'sunburst', cycles: 4, base: 14, amp: 44, phase: 0 },
      { kind: 'line' },
    ], fill(circle(11))),
  // B. A five-petal flower and burst, wrapped in a pinwheel, with a three-fold necklace outside.
  b: () =>
    compose(PALETTES.woodblock, circle(34), [
      { kind: 'flower', at: even(5, 90), radius: 16 },
      { kind: 'sunburst', cycles: 5, base: 12, amp: 40, phase: 90 },
      { kind: 'pinwheel', rings: 4, count: 9, turn: 10 },
      { kind: 'necklace', cycles: 3, steps: 6, ratio: 5, min: 9, max: 32, phase: 30 },
      { kind: 'line' },
    ], fill(circle(13))),
  // C. Lopsided from the centre: a two-fold necklace, a one-sided burst, pinwheel, one great fan.
  c: () =>
    compose(PALETTES.neon, circle(40), [
      { kind: 'necklace', cycles: 2, steps: 5, ratio: 5, min: 8, max: 30, phase: 20 },
      { kind: 'sunburst', cycles: 1, base: 12, amp: 66, power: 3, phase: 110 },
      { kind: 'pinwheel', rings: 3, count: 11, turn: 12 },
      { kind: 'keystone', cycles: 1, steps: 14, ratio: 10, amp: 56, power: 1.5, phase: 290 },
      { kind: 'line' },
    ], fill(circle(15))),
  // D. A square seed: pinwheel, four bumps, four fans, a two-fold burst, beads outermost.
  d: () =>
    compose(PALETTES.midcentury, roundedSquare, [
      { kind: 'line', width: 9 },
      { kind: 'pinwheel', rings: 2, count: 4, turn: 45 },
      { kind: 'flower', at: even(4), radius: 20, width: 7 },
      { kind: 'keystone', cycles: 4, steps: 8, ratio: 5, amp: 28, phase: 0 },
      { kind: 'sunburst', cycles: 2, base: 12, amp: 50, phase: 45 },
      { kind: 'necklace', cycles: 4, steps: 4, ratio: 4, min: 9, max: 30, phase: 45 },
      { kind: 'line' },
    ]),
  // E. A small even burst, a one-cycle necklace, two fans, then a wide pinwheel as the outer field.
  e: () =>
    compose(PALETTES.desert, circle(22), [
      { kind: 'sunburst', cycles: 0, base: 4, amp: 22, pitch: 7 },
      { kind: 'necklace', cycles: 1, steps: 9, ratio: 7, min: 8, max: 38, phase: 150 },
      { kind: 'keystone', cycles: 2, steps: 10, ratio: 6, amp: 36, phase: 60 },
      { kind: 'pinwheel', rings: 5, count: 13, turn: 9 },
      { kind: 'line' },
    ], fill(circle(9))),
};

mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
for (const name of process.env.PICK ? [process.env.PICK] : Object.keys(set)) {
  const t0 = Date.now();
  const { layers, palette } = set[name]();
  // Frame the composition: a square about the centre that holds everything.
  let half = 0;
  for (const { form } of layers) half = Math.max(half, -form.bounds.x0, form.bounds.x1, -form.bounds.y0, form.bounds.y1);
  half += 14;
  const view = { x0: -half, y0: -half, x1: half, y1: half };
  writeFileSync(new URL(`../out/study-set-${name}.png`, import.meta.url), renderPNG(layers, { view, width: 1200, background: palette.background }));
  writeFileSync(new URL(`../out/study-set-${name}.svg`, import.meta.url), renderSVG(layers, { view, cell: CELL, background: palette.background }));
  console.log(`wrote out/study-set-${name}.png and .svg (${palette.name}, half ${half.toFixed(0)}) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
