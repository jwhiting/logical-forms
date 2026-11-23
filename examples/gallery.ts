// The progression of forms, one per tile, left to right and top to bottom:
//   disc, donut, half donut (butt), half donut (round), three segments (butt),
//   three segments (round), sinusoidal thickness, sinusoidal + interrupted,
//   rounded hollow triangle, the same with its expanded contour,
//   half donut whose gap shapes its expanded contour, half donut whose gap is render-only.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Form, Layer } from '../src/index.ts';
import {
  circle, regularPolygon, fill, stroke, wave, union, translate, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const ring = circle(85);
const ink = '#1d1f27';
const accent = '#d1495b';

const tri = regularPolygon(3, 70);
const roundedTri = outline(fill(tri), { expand: 28, cell: 0.5 })[0];
const hollowTri = stroke(roundedTri, { width: 18 });
const expandedTri = union(
  ...outline(hollowTri, { expand: 14, cell: 0.5 }).map((c) => stroke(c, { width: 5 })),
);

const half = { count: 1, gap: 180 };
const halfShaping = stroke(ring, { width: 30, dashes: half, cap: 'round' });
const halfRenderOnly = stroke(ring, { width: 30, dashes: { ...half, affectsContour: false }, cap: 'round' });
const around = (form: Form) =>
  union(...outline(form, { expand: 14, cell: 0.5, outer: false }).map((c) => stroke(c, { width: 5 })));

const tiles: { form: Form; color: string }[][] = [
  [{ form: fill(circle(100)), color: ink }],
  [{ form: stroke(ring, { width: 30 }), color: ink }],
  [{ form: stroke(ring, { width: 30, dashes: { count: 1, gap: 180 } }), color: ink }],
  [{ form: stroke(ring, { width: 30, dashes: { count: 1, gap: 180 }, cap: 'round' }), color: ink }],
  [{ form: stroke(ring, { width: 30, dashes: { count: 3, gap: 30 } }), color: ink }],
  [{ form: stroke(ring, { width: 30, dashes: { count: 3, gap: 30 }, cap: 'round' }), color: ink }],
  [{ form: stroke(ring, { width: wave({ base: 26, amp: 16, cycles: 6 }) }), color: ink }],
  [{
    form: stroke(ring, {
      width: wave({ base: 26, amp: 16, cycles: 6 }),
      dashes: { count: 3, gap: 25, phase: 10 },
      cap: 'round',
    }),
    color: ink,
  }],
  [{ form: hollowTri, color: ink }],
  [{ form: hollowTri, color: ink }, { form: expandedTri, color: accent }],
  [{ form: halfShaping, color: ink }, { form: around(halfShaping), color: accent }],
  [{ form: halfRenderOnly, color: ink }, { form: around(halfRenderOnly), color: accent }],
];

const cols = 6;
const tile = 280;
const rows = Math.ceil(tiles.length / cols);
const layers: Layer[] = [];
tiles.forEach((parts, i) => {
  const dx = ((i % cols) + 0.5) * tile;
  const dy = (rows - Math.floor(i / cols) - 0.5) * tile;
  for (const p of parts) layers.push({ form: translate(p.form, dx, dy), color: p.color });
});

const view = { x0: 0, y0: 0, x1: cols * tile, y1: rows * tile };
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/gallery.png', import.meta.url), renderPNG(layers, { view, width: 1680, background: '#f4f1ea' }));
writeFileSync(new URL('../out/gallery.svg', import.meta.url), renderSVG(layers, { view, cell: 0.75, background: '#f4f1ea' }));
console.log('wrote out/gallery.png and out/gallery.svg');
