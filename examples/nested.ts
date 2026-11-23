// A canvas filled outward from one seed shape. Each layer is a stroke along
// the expanded contour of the layer before it, and each layer changes the
// rules a little: thickness modulation gains cycles and depth, and some
// layers are interrupted. Because every layer follows the real contour of the
// previous one, bumps and gaps echo outward and slowly smooth away.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import {
  regularPolygon, fill, stroke, wave, union, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const HALF = 600; // the canvas is 2 * HALF world units square
const GAP = 9; // space between one layer's edge and the next layer's edge
const CELL = 2; // contour tracing resolution
const origin: [number, number] = [0, 0];

const stops = ['#f6e7c1', '#f2a65a', '#d1495b', '#6a4c93', '#1982c4', '#8ac926'];
const ramp = (t: number): string => {
  const s = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(s);
  const k = s - i;
  const a = stops[i].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const b = stops[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return '#' + a.map((v, c) => Math.round(v + (b[c] - v) * k).toString(16).padStart(2, '0')).join('');
};

/** The rule for layer i: how the stroke along its curve is shaped. */
function layerForm(curve: Curve, i: number): Form {
  const base = 9 + 3 * Math.sin(i * 0.45);
  const width = wave({
    base,
    amp: Math.min(base * 0.6, i * 0.5),
    cycles: 3 + (i % 7),
    phase: i * 37,
  });
  // Interrupted layers come in two kinds. On some the gaps are part of the
  // form, so the next layer wraps each segment. On others the gaps are only
  // drawn: the next layer carries on as if the ring were whole.
  if (i % 5 === 3) {
    const affectsContour = i % 10 === 3;
    const dashes = { count: 3 + i, gap: 150 / (3 + i), phase: i * 11, affectsContour };
    return stroke(curve, { width, dashes, cap: 'round' });
  }
  if (i % 5 === 0 && i > 0) {
    const dashes = { count: 5 + (i % 3), gap: 14, phase: i * 23, affectsContour: false };
    return stroke(curve, { width, dashes, cap: i % 2 ? 'round' : 'butt' });
  }
  return stroke(curve, { width });
}

const seed = outline(fill(regularPolygon(3, 45)), { expand: 22, cell: 0.5, origin });
const layers: Layer[] = [{ form: fill(regularPolygon(3, 30)), color: ramp(0) }];

let curves: Curve[] = seed;
const reach = HALF * Math.SQRT2 + 40;
const t0 = Date.now();
for (let i = 0; i < 80 && curves.length > 0; i++) {
  const form = union(...curves.map((c) => layerForm(c, i)));
  layers.push({ form, color: ramp(i / 48) });
  const b = form.bounds;
  if (Math.min(-b.x0, b.x1, -b.y0, b.y1) > reach) break;
  // Drop specks so stray fragments do not seed their own rings.
  curves = outline(form, { expand: GAP + 5, cell: CELL, origin }).filter((c) => c.area > 400);
}
console.log(`${layers.length} layers derived in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const view = { x0: -HALF, y0: -HALF, x1: HALF, y1: HALF };
const background = '#101116';
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/nested.png', import.meta.url), renderPNG(layers, { view, width: 1200, background }));
console.log(`png written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
writeFileSync(new URL('../out/nested.svg', import.meta.url), renderSVG(layers, { view, cell: CELL, background }));
console.log(`svg written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
