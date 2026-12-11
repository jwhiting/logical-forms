// A set of five compositions from one kit of layer styles. Each composition
// is a seed path and a list of layers, applied from the centre outward; every
// layer follows the expanded contour of the layer inside it.
//
// The styles, each with its own colour:
//   flower    (red)    bumps added to the path
//   keystone  (gold)   fans of short blocks, thick where interruptions are frequent
//   necklace  (blue)   beads whose sizes rise and fall round the loop
//   sunburst  (ink)    radial bars of varying length
//   line      (green)  a plain line
//
// The compositions differ in the order of the styles and in their
// parameters. Several are deliberately lopsided: a style with one cycle
// round the loop is heavy on one side, and every later layer inherits that.
//
//   node examples/study-set.ts        renders all five
//   PICK=c node examples/study-set.ts renders one

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer, Pattern } from '../src/index.ts';
import {
  circle, regularPolygon, bump, fill, stroke, rhythm, frequency, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const CELL = 0.75;
const origin: [number, number] = [0, 0];
const TAU = Math.PI * 2;
const COLOR = { flower: '#d1495b', keystone: '#e09f3e', necklace: '#1982c4', sunburst: '#1d1f27', line: '#3a7d6b' };
const background = '#f4f1ea';

type Spec = { gap?: number } & (
  | { kind: 'flower'; at: number[]; radius: number; width?: number }
  | { kind: 'keystone'; cycles: number; steps: number; ratio: number; base?: number; amp: number; power?: number; phase?: number }
  | { kind: 'necklace'; cycles: number; steps: number; ratio: number; min: number; max: number; phase?: number }
  | { kind: 'sunburst'; cycles: number; base: number; amp: number; power?: number; phase?: number; pitch?: number }
  | { kind: 'line'; width?: number }
);

const wrap = (a: number, n: number) => ((a % n) + n) % n;
const centreOf = (seg: [number, number]) => seg[0] + seg[1] / 2;
const pick = (p: Pattern, shortest: boolean) => p.reduce((a, b) => ((shortest ? b[1] < a[1] : b[1] > a[1]) ? b : a));

/**
 * A rhythm with as many steps as fit while its shortest segment is at least
 * `least` world units long, turned so that its shortest (or longest) segment
 * is centred at `phase` degrees round the loop.
 */
function fitted(
  path: Curve,
  o: { cycles: number; steps: number; ratio: number; gapUnits: number; least: number; phase: number; anchorShortest: boolean },
): Pattern {
  const unit = 360 / path.length; // degrees per world unit
  const shape = { cycles: o.cycles, steps: o.steps, ratio: o.ratio, gap: o.gapUnits * unit };
  const fits = () => {
    try {
      return pick(rhythm(shape), true)[1] >= o.least * unit;
    } catch {
      return false; // the gaps alone do not fit
    }
  };
  while (shape.steps > 2 && !fits()) shape.steps--;
  return rhythm({ ...shape, phase: o.phase - centreOf(pick(rhythm(shape), o.anchorShortest)) });
}

/** How thick a layer can get: the path under it is healed to at least this radius. */
const reachOf = (s: Spec): number =>
  s.kind === 'keystone' ? (s.base ?? 6) + s.amp : s.kind === 'sunburst' ? s.base + s.amp : s.kind === 'necklace' ? s.max : 10;

/** One layer on a path: what is drawn, and what the next contour follows. */
function make(spec: Spec, path: Curve): { drawn: Form; next: Form } {
  switch (spec.kind) {
    case 'line': {
      const f = stroke(path, { width: spec.width ?? 4 });
      return { drawn: f, next: f };
    }
    case 'flower': {
      const f = stroke(bump(path, { at: spec.at, radius: spec.radius, origin }), { width: spec.width ?? 8 });
      return { drawn: f, next: f };
    }
    case 'keystone': {
      const pattern = fitted(path, {
        cycles: spec.cycles, steps: spec.steps, ratio: spec.ratio, gapUnits: 2.4, least: 2.4, phase: spec.phase ?? 0, anchorShortest: true,
      });
      const busy = frequency(pattern);
      const base = spec.base ?? 6;
      const f = stroke(path, {
        width: (u) => base + spec.amp * Math.pow(busy(u), spec.power ?? 1.2),
        variance: 'outward',
        dashes: { pattern, affectsContour: false },
      });
      return { drawn: f, next: f };
    }
    case 'necklace': {
      const unit = 360 / path.length;
      const pattern = fitted(path, {
        cycles: spec.cycles, steps: spec.steps, ratio: spec.ratio, gapUnits: 7, least: spec.min, phase: spec.phase ?? 0, anchorShortest: false,
      });
      const busy = frequency(pattern);
      const smooth = (u: number) => spec.min + (spec.max - spec.min) * (1 - busy(u));
      // Each bead has one thickness along its whole length, so its round
      // ends fit it. The next contour follows the smooth version.
      const beads = pattern.map((seg) => Math.min(seg[1] / unit, smooth(wrap(centreOf(seg) / 360, 1))));
      const start = pattern[0][0];
      const stepped = (u: number) => {
        const a = wrap(u * 360 - start, 360);
        let k = pattern.length - 1;
        while (k > 0 && pattern[k][0] - start > a) k--;
        return beads[k];
      };
      return {
        drawn: stroke(path, { width: stepped, variance: 'outward', dashes: { pattern }, cap: 'round' }),
        next: stroke(path, { width: smooth, variance: 'outward' }),
      };
    }
    case 'sunburst': {
      const pitch = spec.pitch ?? 9; // world units from one bar to the next
      const count = Math.max(8, Math.round(path.length / pitch));
      const ph = (spec.phase ?? 0) / 360;
      const f = stroke(path, {
        width: (u) =>
          spec.base + (spec.cycles === 0 ? spec.amp : spec.amp * Math.pow(0.5 + 0.5 * Math.cos((u - ph) * spec.cycles * TAU), spec.power ?? 2)),
        variance: 'outward',
        dashes: { count, gap: (0.38 * 360) / count, affectsContour: false },
      });
      return { drawn: f, next: f };
    }
  }
}

function compose(seed: Curve, specs: Spec[], centre?: Form): Layer[] {
  const layers: Layer[] = centre ? [{ form: centre, color: COLOR.sunburst }] : [];
  let path = seed;
  specs.forEach((spec, i) => {
    const { drawn, next } = make(spec, path);
    layers.unshift({ form: drawn, color: COLOR[spec.kind] });
    const following = specs[i + 1];
    if (!following) return;
    // Thick layers need a path with no tight hollows, or their blocks and
    // bars converge and cross. Heal to a little more than the layer's reach.
    const heal = Math.max(18, 1.25 * reachOf(following));
    const found = outline(next, { expand: spec.gap ?? 12, cell: CELL, origin, heal });
    path = found.reduce((a, b) => (b.area > a.area ? b : a));
  });
  return layers;
}

const even = (n: number, start = 0) => Array.from({ length: n }, (_, k) => start + (k * 360) / n);
const roundedTriangle = outline(fill(regularPolygon(3, 44)), { expand: 18, cell: 0.5, origin })[0];

const set: Record<string, () => Layer[]> = {
  // A. Necklace at the heart, one cycle: heavy on one side from the start.
  a: () =>
    compose(circle(44), [
      { kind: 'necklace', cycles: 1, steps: 8, ratio: 6, min: 8, max: 34, phase: 200 },
      { kind: 'line' },
      { kind: 'keystone', cycles: 3, steps: 8, ratio: 5, amp: 30, phase: 90 },
      { kind: 'sunburst', cycles: 1, base: 16, amp: 70, phase: 20 },
      { kind: 'line' },
    ], fill(circle(16))),
  // B. Sunburst at the heart, regular, then a flower, beads and a two-sided keystone.
  b: () =>
    compose(circle(26), [
      { kind: 'sunburst', cycles: 8, base: 14, amp: 22, power: 1, pitch: 7 },
      { kind: 'flower', at: even(6, 30), radius: 20 },
      { kind: 'necklace', cycles: 6, steps: 4, ratio: 3.5, min: 8, max: 26, phase: 0 },
      { kind: 'keystone', cycles: 2, steps: 10, ratio: 6, amp: 44, phase: 45 },
      { kind: 'line' },
    ], fill(circle(10))),
  // C. A triangle seed; three-fold layers, then a one-cycle necklace outermost.
  c: () =>
    compose(roundedTriangle, [
      { kind: 'line', width: 9 },
      { kind: 'keystone', cycles: 3, steps: 8, ratio: 5, amp: 30, phase: 90 },
      { kind: 'flower', at: [30, 150, 270], radius: 24, width: 7 },
      { kind: 'sunburst', cycles: 3, base: 14, amp: 48, phase: 30 },
      { kind: 'necklace', cycles: 1, steps: 10, ratio: 7, min: 9, max: 36, phase: 270 },
      { kind: 'line' },
    ]),
  // D. Two necklaces: a regular seven-fold one, then a one-cycle one that tips the balance.
  d: () =>
    compose(circle(34), [
      { kind: 'flower', at: even(7), radius: 11, width: 7 },
      { kind: 'necklace', cycles: 7, steps: 3, ratio: 3, min: 7, max: 20, phase: 180 / 7 },
      { kind: 'necklace', cycles: 1, steps: 9, ratio: 8, min: 8, max: 40, phase: 120 },
      { kind: 'sunburst', cycles: 2, base: 14, amp: 60, phase: 30 },
      { kind: 'keystone', cycles: 5, steps: 8, ratio: 5, amp: 26, phase: 0 },
      { kind: 'line' },
    ], fill(circle(12))),
  // E. Everything one-sided: a single bump, a single burst, a single great fan.
  e: () =>
    compose(circle(40), [
      { kind: 'flower', at: [70], radius: 30, width: 9 },
      { kind: 'line' },
      { kind: 'sunburst', cycles: 1, base: 10, amp: 64, power: 3, phase: 250 },
      { kind: 'necklace', cycles: 2, steps: 5, ratio: 5, min: 8, max: 30, phase: 160 },
      { kind: 'keystone', cycles: 1, steps: 14, ratio: 10, amp: 60, power: 1.5, phase: 70 },
      { kind: 'line' },
    ], fill(circle(14))),
};

mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
for (const name of process.env.PICK ? [process.env.PICK] : Object.keys(set)) {
  const t0 = Date.now();
  const layers = set[name]();
  // Frame the composition: a square about the centre that holds everything.
  let half = 0;
  for (const { form } of layers) half = Math.max(half, -form.bounds.x0, form.bounds.x1, -form.bounds.y0, form.bounds.y1);
  half += 14;
  const view = { x0: -half, y0: -half, x1: half, y1: half };
  writeFileSync(new URL(`../out/study-set-${name}.png`, import.meta.url), renderPNG(layers, { view, width: 1200, background }));
  writeFileSync(new URL(`../out/study-set-${name}.svg`, import.meta.url), renderSVG(layers, { view, cell: CELL, background }));
  console.log(`wrote out/study-set-${name}.png and .svg (half ${half.toFixed(0)}) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
