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
import type { Curve, Form, Layer, Pattern } from '../src/index.ts';
import {
  circle, regularPolygon, bump, fill, stroke, rhythm, frequency, outline, renderPNG, renderSVG,
} from '../src/index.ts';

const CELL = 0.75;
const origin: [number, number] = [0, 0];
const TAU = Math.PI * 2;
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

type Spec = { gap?: number } & (
  | { kind: 'flower'; at: number[]; radius: number; width?: number }
  | { kind: 'keystone'; cycles: number; steps: number; ratio: number; base?: number; amp: number; power?: number; phase?: number }
  | { kind: 'necklace'; cycles: number; steps: number; ratio: number; min: number; max: number; phase?: number }
  | { kind: 'sunburst'; cycles: number; base: number; amp: number; power?: number; phase?: number; pitch?: number }
  | { kind: 'pinwheel'; rings: number; count: number; turn: number; width?: number; spacing?: number; phase?: number }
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

const largest = (curves: { area: number }[]) => curves.reduce((a, b) => (b.area > a.area ? b : a));

/** One layer on a path: what is drawn (one form per colour), and what the next contour follows. */
function make(spec: Spec, path: Curve): { drawn: Form | Form[]; next: Form } {
  switch (spec.kind) {
    case 'pinwheel': {
      // Plain dashed rings. Each follows the contour of the ring inside it
      // and starts its dashes `turn` degrees further round.
      const width = spec.width ?? 9;
      const drawn: Form[] = [];
      let ringPath = path;
      let whole = stroke(ringPath, { width });
      for (let j = 0; j < spec.rings; j++) {
        if (j > 0) {
          ringPath = largest(outline(whole, { expand: spec.spacing ?? 7, cell: CELL, origin, heal: 18 })) as unknown as Curve;
          whole = stroke(ringPath, { width });
        }
        const dashes = { count: spec.count, gap: (0.3 * 360) / spec.count, phase: (spec.phase ?? 0) + j * spec.turn };
        drawn.push(stroke(ringPath, { width, dashes, cap: 'round' }));
      }
      return { drawn, next: whole };
    }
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
