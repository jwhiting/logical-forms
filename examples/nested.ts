// A canvas filled outward from one seed shape. Each layer is a stroke along
// the expanded contour of the layer before it, and each layer changes the
// rules a little: thickness is constant except on an occasional layer that
// undulates, and two layers in three are interrupted, either regularly or with a rhythm of swelling and
// shrinking segment lengths. Interruptions are only drawn; every contour
// follows the uninterrupted ring, so only thickness variance echoes outward.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import {
  regularPolygon, fill, stroke, swell, regular, rhythm, union, outline, dipRadius, renderPNG, renderSVG,
} from '../src/index.ts';

const HALF = 600; // the canvas is 2 * HALF world units square
const GAP = 9; // space between one layer's edge and the next layer's edge
const CELL = 2; // contour tracing resolution
const TRIGGER = 20; // a dip this tight counts as a crease and switches healing on
const HEAL_GROWTH = 6; // how much the healing radius grows per layer once on
const HEAL_MAX = 160; // where the healing radius stops growing
let healRadius = 0; // 0 means healing is off
let previousTightest = Infinity;
const origin: [number, number] = [0, 0];
const healed: string[] = [];
const dips: string[] = [];

const stops = ['#f6e7c1', '#f2a65a', '#d1495b', '#6a4c93', '#1982c4', '#8ac926'];
const ramp = (t: number): string => {
  const s = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(s);
  const k = s - i;
  const a = stops[i].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const b = stops[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return '#' + a.map((v, c) => Math.round(v + (b[c] - v) * k).toString(16).padStart(2, '0')).join('');
};

// Undulations round the loop for each successive layer that varies its thickness.
const VARIANCE_CYCLES = [5, 3, 8, 4, 11];

/** The rule for layer i: how the stroke along its curve is shaped. */
function layerForm(curve: Curve, i: number): Form {
  // Thickness is constant by default. Once in a while a layer adds variance,
  // and because contours follow thickness, its bumps shape every layer after it.
  if (i % 9 === 6) {
    const k = Math.floor(i / 9);
    // Variance is outward only: the inner edge stays parallel to the layer
    // before, and the swelling goes entirely into the outer edge.
    // The first variance layer is exaggerated to show how the valleys between
    // its lobes sharpen into creases as later layers expand around it.
    const amp = k === 0 ? 36 : 14;
    const width = swell({ base: 9, amp, cycles: VARIANCE_CYCLES[k % VARIANCE_CYCLES.length], phase: i * 37 });
    return stroke(curve, { width, variance: 'outward' });
  }
  const width = 9;
  // Every interruption is render-only: contours always follow the whole ring.
  // Gaps are sized in world units so they look the same on small and large rings.
  const deg = (units: number) => (units / curve.length) * 360;
  const cap = i % 4 === 1 ? 'butt' : 'round';
  if (i % 3 === 1) {
    // Rhythmic: segment lengths swell and shrink round the loop.
    const pattern = rhythm({
      cycles: 1 + (i % 4),
      steps: 4 + Math.floor(i / 5),
      ratio: 8 + i / 2,
      gap: deg(9),
      phase: i * 29,
    });
    return stroke(curve, { width, dashes: { pattern, affectsContour: false }, cap });
  }
  if (i % 3 === 2) {
    // Regular: equal segments, more of them on larger rings.
    const pattern = regular({ count: 4 + i, gap: deg(9), phase: i * 17 });
    return stroke(curve, { width, dashes: { pattern, affectsContour: false }, cap });
  }
  return stroke(curve, { width });
}

// The seed is drawn, and the first ring follows its expanded contour.
const seedForm = fill(regularPolygon(3, 45));
const seed = outline(seedForm, { expand: 22, cell: 0.5, origin });
const layers: Layer[] = [{ form: seedForm, color: ramp(0) }];

let curves: Curve[] = seed;
const reach = HALF * Math.SQRT2 + 40;
const t0 = Date.now();
for (let i = 0; i < 80 && curves.length > 0; i++) {
  const form = union(...curves.map((c) => layerForm(c, i)));
  layers.push({ form, color: ramp(i / 48) });
  const b = form.bounds;
  if (Math.min(-b.x0, b.x1, -b.y0, b.y1) > reach) break;
  // Drop specks so stray fragments do not seed their own rings.
  let next = outline(form, { expand: GAP + 5, cell: CELL, origin }).filter((c) => c.area > 400);
  // Crease removal switches itself on when a contour's tightest inward dip
  // reaches TRIGGER (a crease, or one step from it). To avoid a jump, the
  // first healed contour only gets back the radius the contour before it
  // had; after that the healing radius grows a little each layer.
  const tightest = Math.min(...next.map((c) => dipRadius(c)));
  dips.push(`${i + 1}:${tightest === Infinity ? 'none' : tightest.toFixed(0)}`);
  if (healRadius === 0 && tightest < TRIGGER) healRadius = Math.min(HEAL_MAX, previousTightest);
  else if (healRadius > 0) healRadius = Math.min(HEAL_MAX, healRadius + HEAL_GROWTH);
  if (healRadius > 0) {
    next = outline(form, { expand: GAP + 5, cell: CELL, origin, heal: healRadius }).filter((c) => c.area > 400);
    healed.push(`${i + 1}:${healRadius.toFixed(0)}`);
  }
  previousTightest = tightest;
  curves = next;
}
console.log(`tightest dip per contour, as layer:radius: ${dips.join(' ')}`);
console.log(`healed contours, as layer:healing radius: ${healed.join(', ') || 'none'}`);
console.log(`${layers.length} layers derived in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const view = { x0: -HALF, y0: -HALF, x1: HALF, y1: HALF };
const background = '#101116';
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
writeFileSync(new URL('../out/nested.png', import.meta.url), renderPNG(layers, { view, width: 1200, background }));
console.log(`png written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
writeFileSync(new URL('../out/nested.svg', import.meta.url), renderSVG(layers, { view, cell: CELL, background }));
console.log(`svg written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
