// A canvas filled outward from a circle. Each layer is a stroke along the
// expanded contour of the layer before it. Every layer varies in thickness,
// outward only, and two layers in three are interrupted: regularly, or with a
// rhythm of swelling and shrinking segment lengths, where the band is
// thickest where the interruptions come fastest. Interruptions are only
// drawn; contours follow the uninterrupted ring, so thickness is what echoes
// outward. Creases that develop are left alone.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import {
  circle, bump, fill, stroke, swell, regular, rhythm, frequency, union, outline, dipRadius, renderPNG, renderSVG,
} from '../src/index.ts';

const HALF = 600; // the canvas is 2 * HALF world units square
const GAP = 9; // space between one layer's edge and the next layer's edge
const CELL = 2; // contour tracing resolution
const HEALING = process.env.HEAL === '1'; // set HEAL=1 to switch it on. Off: crease healing is switched off; creases are left to form and persist
const TRIGGER = 20; // a dip this tight counts as a crease and switches healing on
const HEAL_GROWTH = 6; // how much the healing radius grows per layer once on
const HEAL_MAX = 160; // where the healing radius stops growing
let healRadius = 0; // 0 means healing is off
let previousTightest = Infinity;
const origin: [number, number] = [0, 0];
// Study aids: CLOSEUP="cx,cy,half" renders only that window to out/closeup.png,
// and LAYERS=n stops after n layers.
const CLOSEUP = process.env.CLOSEUP?.split(',').map(Number);
const MAX_LAYERS = Number(process.env.LAYERS ?? 80);
const BUMP = { layer: 9, at: 60, radius: 55 }; // which layer bumps, where round the loop (degrees), how big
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

/** The rule for layer i: how the stroke along its curve is shaped. */
function layerForm(curve: Curve, i: number): Form {
  // Every interruption is render-only: contours always follow the whole ring.
  // Gaps are sized in world units so they look the same on small and large rings.
  const deg = (units: number) => (units / curve.length) * 360;
  // Every layer varies in thickness, outward only: the inner edge stays
  // parallel to the layer before and the swelling goes into the outer edge.
  if (i % 3 === 1) {
    // Rhythmic: segment lengths swell and shrink round the loop, and the
    // band is thickest where the interruptions come fastest.
    const pattern = rhythm({
      cycles: 1 + (i % 4),
      steps: 4 + Math.floor(i / 5),
      ratio: 8 + i / 2,
      gap: deg(9),
      phase: i * 29,
    });
    const busy = frequency(pattern);
    const width = (u: number) => 9 + 38 * Math.pow(busy(u), 2);
    return stroke(curve, { width, variance: 'outward', dashes: { pattern, affectsContour: false }, cap: 'butt' });
  }
  const width = swell({ base: 9, amp: 6, cycles: 3 + (i % 7), phase: i * 37 });
  if (i % 3 === 2) {
    // Regular: equal segments, more of them on larger rings.
    const pattern = regular({ count: 4 + i, gap: deg(9), phase: i * 17 });
    return stroke(curve, { width, variance: 'outward', dashes: { pattern, affectsContour: false }, cap: 'round' });
  }
  return stroke(curve, { width, variance: 'outward' });
}

// The seed is drawn, and the first ring follows its expanded contour.
const seedForm = fill(circle(40));
const seed = outline(seedForm, { expand: 22, cell: 0.5, origin });
const layers: Layer[] = [{ form: seedForm, color: ramp(0) }];

let curves: Curve[] = seed;
const reach = HALF * Math.SQRT2 + 40;
const t0 = Date.now();
for (let i = 0; i < MAX_LAYERS && curves.length > 0; i++) {
  // One layer's path takes a semicircular detour; later layers wrap round it.
  if (i === BUMP.layer) curves = curves.map((c) => bump(c, { at: BUMP.at, radius: BUMP.radius, origin }));
  const form = union(...curves.map((c) => layerForm(c, i)));
  layers.push({ form, color: ramp(i / 48) });
  const b = form.bounds;
  if (Math.min(-b.x0, b.x1, -b.y0, b.y1) > reach) break;
  // Drop specks so stray fragments do not seed their own rings.
  let next = outline(form, { expand: GAP + 5, cell: CELL, origin }).filter((c) => c.area > 400);
  // Crease removal switches itself on when a contour's tightest inward dip
  // reaches TRIGGER (a crease, or one step from it). To avoid a jump, the
  // first healed contour only gets back roughly one step of tightening
  // (the radius the contour before it had, or just above TRIGGER if that
  // contour had no dips); after that the healing radius grows each layer.
  const tightest = Math.min(...next.map((c) => dipRadius(c)));
  dips.push(`${i + 1}:${tightest === Infinity ? 'none' : tightest.toFixed(0)}`);
  if (!HEALING) healRadius = 0;
  else if (healRadius === 0 && tightest < TRIGGER) healRadius = Math.min(previousTightest, TRIGGER + HEAL_GROWTH);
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

const background = '#101116';
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
if (CLOSEUP) {
  const [cx, cy, half] = CLOSEUP;
  const view = { x0: cx - half, y0: cy - half, x1: cx + half, y1: cy + half };
  writeFileSync(new URL('../out/closeup.png', import.meta.url), renderPNG(layers, { view, width: 1200, background }));
  console.log('wrote out/closeup.png');
} else {
  const view = { x0: -HALF, y0: -HALF, x1: HALF, y1: HALF };
  writeFileSync(new URL('../out/nested.png', import.meta.url), renderPNG(layers, { view, width: 1200, background }));
  console.log(`png written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  writeFileSync(new URL('../out/nested.svg', import.meta.url), renderSVG(layers, { view, cell: CELL, background }));
  console.log(`svg written at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
