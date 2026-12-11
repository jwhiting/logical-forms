// A canvas filled outward from a circle. Each layer is a stroke along the
// expanded contour of the layer before it. Rings alternate. A dotted ring has
// two regions of dense interruption, opposite each other, where the band
// swells (outward only) into one large dot at the apex. The ring after it is
// a plain line. Each dotted ring is turned 30 degrees from the last dotted
// ring. The tenth ring carries six semicircular bumps, 60 degrees apart.
// Interruptions are only drawn; contours follow the uninterrupted ring.
// Creases that develop are healed.

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import {
  circle, bump, fill, stroke, rhythm, frequency, union, outline, dipRadius, renderPNG, renderSVG,
} from '../src/index.ts';

const HALF = 600; // the canvas is 2 * HALF world units square
const GAP = 9; // space between one layer's edge and the next layer's edge
const CELL = 2; // contour tracing resolution
const HEALING = process.env.HEAL !== '0'; // crease healing is on; set HEAL=0 to leave creases to form and persist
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
// Animation: T runs from 0 to 1 over the movie (see examples/animate.ts).
// OUT names the frame's file and SIZE its width in pixels.
const T = process.env.T === undefined ? null : Number(process.env.T);
const OUT = process.env.OUT;
const SIZE = Number(process.env.SIZE ?? 1200);
// Still: 30. Animated: sweeps 0 -> 60 -> 0, so the movie loops.
const TURN = 30; // each dotted ring's dense regions sit this many degrees further round than the last dotted ring
const SWELL = Number(process.env.SWELL ?? 18); // extra thickness at the centre of a dense region, on top of 9
const APEX = Number(process.env.APEX ?? 2); // the dot at the centre of a dense region is this many times the thickness around it
// The tenth ring (index 9) carries six bumps, 60 degrees apart.
const BUMP = { layer: 9, at: [0, 60, 120, 180, 240, 300], radius: 40 };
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
  // Every second ring is a plain line: constant thickness, no interruptions.
  // It gives the piece a calm contour between one dotted ring and the next.
  if (i % 2 === 1) return stroke(curve, { width: 9 });
  // Where this ring's dense regions sit. Animated, every dotted ring turns half
  // a turn over the movie; the two regions are opposite, so the end matches the start.
  const angle = (i / 2) * TURN + 180 * (T ?? 0);
  // Every layer varies in thickness, outward only: the inner edge stays
  // parallel to the layer before and the swelling goes into the outer edge.
  // Every ring follows the same rule: two dense regions, opposite each
  // other. The ratio grows with the ring, and the ring gets as many steps as
  // it can hold while its shortest segment stays at least as long as the band
  // is thick there. A shorter segment with round ends would shrink to a dot
  // narrower than the band, hiding the thickness exactly where it peaks.
  const shortestOf = (pattern: [number, number][]) =>
    pattern.slice(0, pattern.length / 2).reduce((a, b) => (b[1] < a[1] ? b : a));
  const shape = { cycles: 2, steps: 5 + Math.floor(i / 2), ratio: 4 + i, gap: deg(9) };
  while (shape.steps > 2 && shortestOf(rhythm(shape))[1] < deg(9 + SWELL)) shape.steps--;
  // The dense region is centred on the shortest segment. Find where that
  // falls with no rotation, then rotate so it sits at this ring's angle.
  const shortest = shortestOf(rhythm(shape));
  const base = rhythm({ ...shape, phase: angle - (shortest[0] + shortest[1] / 2) });
  const busy = frequency(base);
  // The apex: the shortest segment of each dense region is stretched to
  // APEX times its thickness and the band is that thick along it, so it
  // draws as one large dot. The other segments shrink very slightly to make
  // room. The extra thickness swells and falls away smoothly, reaching one
  // dot-width to either side, so the near ends of the neighbouring segments
  // are slightly thicker too.
  const apexSize = APEX * (9 + SWELL);
  const per = base.length / 2;
  const room = 180 - per * shape.gap;
  const squeeze = (room - deg(apexSize)) / (room - shortest[1]);
  if (!(squeeze > 0)) throw new Error('no room for the apex dot');
  const pattern: [number, number][] = [];
  let at = 0;
  let apexCentre = 0;
  base.forEach(([, len], k) => {
    const isApex = k % per === shape.steps - 1;
    const l = isApex ? deg(apexSize) : len * squeeze;
    if (isApex && k < per) apexCentre = at + l / 2;
    pattern.push([at, l]);
    at += l + shape.gap;
  });
  for (const seg of pattern) seg[0] += angle - apexCentre;
  const peak = (u: number) => {
    const d = Math.abs(((((u * 360 - angle + 90) % 180) + 180) % 180) - 90); // degrees from the nearest apex centre
    // A smooth bell, one dot-width to either side of the centre, with no
    // flat top and no corners where it starts or ends.
    const f = d / deg(apexSize);
    return f >= 1 ? 0 : Math.pow(Math.cos((f * Math.PI) / 2), 2);
  };
  const width = (u: number) => {
    const w = 9 + SWELL * Math.pow(busy(u), 2);
    return w + (apexSize - w) * peak(u);
  };
  return stroke(curve, { width, variance: 'outward', dashes: { pattern, affectsContour: false }, cap: 'round' });
}

// The seed is drawn, and the first ring follows its expanded contour.
const seedForm = fill(circle(40));
const seed = outline(seedForm, { expand: 22, cell: 0.5, origin });
const layers: Layer[] = [{ form: seedForm, color: ramp(0) }];

let curves: Curve[] = seed;
const t0 = Date.now();
for (let i = 0; i < MAX_LAYERS && curves.length > 0; i++) {
  // One layer's path takes a semicircular detour; later layers wrap round it.
  if (i === BUMP.layer) curves = curves.map((c) => bump(c, { at: BUMP.at, radius: BUMP.radius, origin }));
  const form = union(...curves.map((c) => layerForm(c, i)));
  layers.push({ form, color: ramp(i / 48) });
  // Stop once a ring's path passes outside all four corners of the canvas.
  // (Rings are not round, so their overall extent is not a safe test.)
  const corners = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]];
  if (curves.some((c) => corners.every(([x, y]) => c.inside(x, y)))) break;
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
if (OUT) {
  const view = { x0: -HALF, y0: -HALF, x1: HALF, y1: HALF };
  writeFileSync(OUT, renderPNG(layers, { view, width: SIZE, background }));
  console.log(`wrote ${OUT} at ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} else if (CLOSEUP) {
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
