// Colonies on a dish, grown together one ring at a time. Three rules for how
// colonies limit each other, selected with MODE, on the same dish with the
// same starting points and the same styles per colony:
//
//   MODE=straight  Each colony grows as if alone and is cut off along a
//                  border fixed in advance from the distances to the starting
//                  points. Borders are straight or nearly so. (The rule of
//                  examples/colonies.ts.)
//   MODE=arrival   Each colony still grows as if alone, but ground goes to
//                  whichever colony's rings actually get there first, so the
//                  borders follow the colonies' real shapes. Rings are cut
//                  off where they cross a border.
//   MODE=together  Colonies really block each other: each new ring is derived
//                  from the colony's shape as already hemmed in, so growth
//                  stalls where it is blocked, carries on where it is free,
//                  and flows round obstacles.
//
// One tick of time is one layer for every colony still growing.
//
//   MODE=together PICK=a node examples/colonies-grown.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Bounds, Curve, FieldNode, Form, Layer, PolyCurve } from '../src/index.ts';
import { circle, fill, intersect, contours, outline, translate, renderPNG } from '../src/index.ts';
import type { Spec } from './kit.ts';
import { make, reachOf, largest, settings, origin } from './kit.ts';
import { R as DISH_RADIUS, random, SCHEMES, DISHES, nextSpec } from './colonies.ts';

type Mode = 'straight' | 'arrival' | 'together';
const TURN = 2 * Math.PI;

/** Everything about a dish that can be turned up or down. The defaults are the dishes as recorded in the iterations. */
export const TUNE = {
  /** Replaces the dish's own seed: a different arrangement and different choices. */
  seed: null as number | null,
  /** Replaces the dish's own number of colonies. */
  colonies: null as number | null,
  radius: DISH_RADIUS, // the dish's radius, world units
  gap: 6, // bare dish kept between two colonies' grounds
  inset: 5, // rings stop this far inside their colony's ground where it is hemmed in
  step: 12, // how far each new ring's path lies beyond the ring before
  heal: 1, // multiplies how strongly creases are healed; 0 leaves them
  thickness: 1, // multiplies the size of every style: widths, bumps, beads, bars
  ticks: 60, // the most rings any colony may lay
  minGain: 250, // a colony stops once a ring gains it less ground than this
  shortLived: 0.35, // the chance that a colony (after the first two) stops after a few rings
  seedSize: 1, // multiplies the size each colony starts at
  drift: 1, // animation: multiplies how far starting points travel
  breathe: 1, // animation: multiplies how much thicknesses swell and shrink
  travel: 1, // animation: multiplies how far patterns travel round their rings
  /** Which styles colonies may use. */
  styles: { flower: true, keystone: true, necklace: true, sunburst: true, pinwheel: true, line: true } as Record<Spec['kind'], boolean>,
};
export type Tune = typeof TUNE;

/** A style with all its sizes multiplied by k. */
function sized(spec: Spec, k: number): Spec {
  if (k === 1) return spec;
  switch (spec.kind) {
    case 'line':
      return { ...spec, width: (spec.width ?? 4) * k };
    case 'flower':
      return { ...spec, radius: spec.radius * k, width: (spec.width ?? 8) * k };
    case 'keystone':
      return { ...spec, base: (spec.base ?? 6) * k, amp: spec.amp * k };
    case 'necklace':
      return { ...spec, min: spec.min * k, max: spec.max * k };
    case 'sunburst':
      return { ...spec, base: spec.base * k, amp: spec.amp * k };
    case 'pinwheel':
      return { ...spec, width: (spec.width ?? 9) * k, spacing: (spec.spacing ?? 7) * k };
  }
}

export interface DishOpts {
  pick: string;
  mode: Mode;
  /** Image width the dish is meant for. Contours are traced on a grid matched to it (about half a pixel), which is where most of the time goes. */
  size: number;
  cell?: number;
  /**
   * Animation: runs from 0 to 1 over a looping movie (see examples/animate.ts);
   * null for the still. Over the loop each colony's starting point travels a
   * small circle, patterns travel round their rings, and thicknesses swell
   * and shrink. Each colony's sequence of styles is fixed in advance so that
   * it is the same in every frame.
   */
  t: number | null;
  /** Settings to change from their defaults (see TUNE). */
  tune?: Partial<Tune>;
  log?: (line: string) => void;
}

/** A form known only by its description, for evaluators that read descriptions (gpu.ts). */
const described = (node: FieldNode): Form => ({
  bounds: { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity },
  exact: false,
  node,
  f: () => {
    throw new Error('this form has a description only');
  },
});

interface Colony {
  x: number;
  y: number;
  head: number;
  rng: ReturnType<typeof random>;
  colour: Record<string, string | string[]>;
  ground: string;
  lifespan: number;
  growing: boolean;
  path: Curve; // where the next layer goes, in the colony's own coordinates
  script: Spec[]; // its styles in order; fixed in advance when animating
  done: number; // layers laid so far
  body: Form; // the ground it holds so far, in dish coordinates
  area: number;
  layers: Layer[]; // in dish coordinates, innermost last
}

/** Grow a dish and return what to draw. */
export function growDish(o: DishOpts): { layers: Layer[]; view: Bounds; background: string } {
  const { pick: PICK, mode: MODE, size: SIZE, t: T } = o;
  settings.cell = o.cell ?? (1.2 * 1100) / SIZE;
  const tune: Tune = { ...TUNE, ...o.tune, styles: { ...TUNE.styles, ...o.tune?.styles } };
  const { gap: GAP, inset: INSET, step: STEP, ticks: MAX_TICKS, radius: R } = tune;
  const d = { ...DISHES[PICK], seed: tune.seed ?? DISHES[PICK].seed, colonies: tune.colonies ?? DISHES[PICK].colonies };
  // The next style for a colony: one of those allowed, at the chosen size.
  const permitted = (Object.keys(tune.styles) as Spec['kind'][]).filter((k) => tune.styles[k]);
  const choose = (source: ReturnType<typeof random>, rho: number, previous: Spec['kind'] | null): Spec => {
    if (permitted.length === 6 && tune.thickness === 1) return nextSpec(source, rho, previous);
    // With one style allowed it must be allowed to follow itself.
    for (let tries = 0; tries < 60; tries++) {
      const spec = nextSpec(source, rho, permitted.length > 1 ? previous : null);
      if (tune.styles[spec.kind]) return sized(spec, tune.thickness);
    }
    return sized({ kind: 'line', width: 4 }, tune.thickness);
  };
  const rng = random(d.seed);
  const apart = (1.15 * R) / Math.sqrt(d.colonies);
  const starts: { x: number; y: number; head: number }[] = [];
  for (let tries = 0; starts.length < d.colonies && tries < 20000; tries++) {
    const r = Math.max(R - 130, 0.45 * R) * Math.sqrt(rng.next()); // small dishes keep some room to place starts
    const a = rng.between(0, 2 * Math.PI);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    const need = tries < 10000 ? apart : apart * 0.7;
    if (starts.every((s) => Math.hypot(s.x - x, s.y - y) >= need)) starts.push({ x, y, head: rng.between(0, 0.3 * apart) });
  }

  if (T !== null) {
    // Each starting point travels its own small circle, so the colonies set
    // off in different directions and are back where they began at the end.
    starts.forEach((s, i) => {
      const m = random(d.seed * 7919 + i);
      const at = m.between(0, TURN);
      const size = m.between(25, 45) * tune.drift;
      const way = m.next() < 0.5 ? -1 : 1;
      s.x += size * (Math.cos(TURN * T * way + at) - Math.cos(at));
      s.y += size * (Math.sin(TURN * T * way + at) - Math.sin(at));
    });
  }

  /** How much one layer adds to a colony's radius, roughly; used to plan styles ahead. */
  const advance = (spec: Spec) => (spec.kind === 'pinwheel' ? spec.rings * ((spec.width ?? 9) + (spec.spacing ?? 7)) : reachOf(spec)) + STEP;

  /** A layer's settings at time T: patterns travel round the ring, thicknesses breathe. */
  function atTime(spec: Spec, colony: number, layer: number): Spec {
    if (T === null) return spec;
    const m = random(d.seed * 104729 + colony * 1009 + layer * 31);
    const way = m.next() < 0.5 ? -1 : 1;
    const at = m.between(0, TURN);
    const breathe = (depth: number) => Math.max(0.05, 1 + depth * tune.breathe * Math.sin(TURN * T + at));
    // Travel by one repeat of the pattern over the loop, so the end matches the start.
    const travel = (repeats: number) => (tune.travel * way * 360 * T) / Math.max(1, repeats);
    switch (spec.kind) {
      case 'line':
        return spec;
      case 'flower':
        return { ...spec, at: spec.at.map((a) => a + travel(spec.at.length)), radius: spec.radius * breathe(0.2) };
      case 'keystone':
        return { ...spec, phase: (spec.phase ?? 0) + travel(spec.cycles), amp: spec.amp * breathe(0.4) };
      case 'necklace':
        return { ...spec, phase: (spec.phase ?? 0) + travel(spec.cycles), max: Math.max(spec.min + 3, spec.max * breathe(0.3)) };
      case 'sunburst':
        return { ...spec, phase: (spec.phase ?? 0) + (spec.cycles ? travel(spec.cycles) : 0), amp: spec.amp * breathe(0.45) };
      case 'pinwheel':
        return { ...spec, phase: travel(spec.count), turn: spec.turn + 6 * Math.sin(TURN * T + at) };
    }
  }

  const colonies: Colony[] = starts.map((s, i) => {
    // Each colony has its own random source, so it makes the same choices in every mode.
    const own = random(d.seed * 1000 + i);
    const scheme = SCHEMES[d.schemes[i % d.schemes.length]];
    const inks = own.shuffle(scheme.inks);
    const rho = own.between(13, 26) * tune.seedSize;
    const lifespan = i >= 2 && own.next() < tune.shortLived ? own.int(3, 6) : MAX_TICKS;
    const script = [choose(own, rho, null)];
    if (T !== null) {
      // Plan every layer now, from a nominal size, so the plan cannot depend on the frame.
      for (let k = 1, size = rho; k <= MAX_TICKS; k++) {
        size += advance(script[k - 1]);
        script.push(choose(own, size, script[k - 1].kind));
      }
    }
    return {
      ...s,
      rng: own,
      colour: { flower: inks[0], keystone: inks[1], necklace: inks[2], sunburst: inks[3], line: inks[3], pinwheel: [inks[4], inks[0]] },
      ground: scheme.ground,
      lifespan,
      growing: true,
      path: circle(rho),
      script,
      done: 0,
      body: translate(fill(circle(rho), 40), s.x, s.y),
      area: Math.PI * rho * rho,
      layers: [{ form: translate(fill(circle(rho * 0.42)), s.x, s.y), color: inks[3] }],
    };
  });
  const shortLived = colonies.map((c) => c.lifespan < MAX_TICKS);

  /** Positive where colony i may not put ground, in dish coordinates. */
  const barred = (i: number) => (x: number, y: number) => {
    const me = colonies[i];
    let m = Math.hypot(x, y) - (R - 4);
    for (let j = 0; j < colonies.length; j++) {
      if (j === i) continue;
      const other = colonies[j];
      let v: number;
      if (MODE === 'straight' && !shortLived[i] && !shortLived[j]) {
        // A border fixed in advance: nearer starting point wins, less a head start.
        v = (Math.hypot(x - me.x, y - me.y) - me.head - (Math.hypot(x - other.x, y - other.y) - other.head)) / 2 + GAP / 2;
      } else {
        // Whatever the other colony already holds, plus a gap.
        v = GAP - other.body.f(x, y);
      }
      if (v > m) m = v;
    }
    return m;
  };

  const t0 = Date.now();
  for (let tick = 1; tick <= MAX_TICKS && colonies.some((c) => c.growing); tick++) {
    // Alternate the order so no colony always claims first.
    const order = colonies.map((_, i) => i);
    if (tick % 2 === 0) order.reverse();
    for (const i of order) {
      const c = colonies[i];
      if (!c.growing) continue;
      const planned = c.script[c.done];
      let spec = atTime(planned, i, c.done);
      let made: ReturnType<typeof make>;
      try {
        made = make(spec, c.path);
      } catch {
        // The style does not fit this path at these settings (bumps overlapping, gaps leaving no room): lay a plain line instead.
        spec = { kind: 'line', width: 4 * tune.thickness };
        made = make(spec, c.path);
      }
      const { drawn, next } = made;
      const rho = Math.sqrt(c.area / Math.PI);
      if (c.script.length <= c.done + 1) c.script.push(choose(c.rng, rho + reachOf(planned) + STEP, planned.kind));
      const following = atTime(c.script[c.done + 1], i, c.done + 1);
      const heal = tune.heal * Math.max(18, 1.25 * reachOf(following));
      // Where the colony would get to this tick if nothing stood in its way...
      const reached = outline(next, { expand: STEP, cell: settings.cell, origin, heal });
      if (reached.length === 0) {
        c.growing = false;
        continue;
      }
      const free = largest(reached);
      // ...and what it actually gets: that, less what is barred.
      const bar = barred(i);
      const dishBox = { x0: -R - c.x, y0: -R - c.y, x1: R - c.x, y1: R - c.y };
      // The same thing as a description: outside the dish, or within GAP of another colony's ground.
      const barredNode: FieldNode | undefined =
        MODE === 'straight'
          ? undefined
          : {
              op: 'max',
              of: [
                described({ op: 'circle', cx: -c.x, cy: -c.y, r: R - 4 }),
                ...colonies
                // Only those near enough to matter: the rest cannot bar any of this ground.
                  .filter((other) => {
                    const b = other.body.bounds;
                    const m = GAP + 8;
                    return (
                      other !== c &&
                      b.x1 - c.x > free.bounds.x0 - m &&
                      b.x0 - c.x < free.bounds.x1 + m &&
                      b.y1 - c.y > free.bounds.y0 - m &&
                      b.y0 - c.y < free.bounds.y1 + m
                    );
                  })
                  .map((other) => described({ op: 'affine', of: translate(other.body, -c.x, -c.y), scale: -1, bias: GAP })),
              ],
            };
      const allowed: Form = { bounds: dishBox, exact: false, node: barredNode, f: (x, y) => bar(x + c.x, y + c.y) };
      const loops = contours(intersect(fill(free as unknown as Curve), allowed), { cell: settings.cell, origin });
      const solid = loops.filter((l) => !l.hole);
      if (solid.length === 0) {
        c.growing = false;
        continue;
      }
      const outer = solid.reduce((a, b) => (b.area > a.area ? b : a));
      const holes = loops.filter((l) => l.hole && l.area > 40 && outer.inside(l.point(0)[0], l.point(0)[1]));
      const area = outer.area - holes.reduce((sum, h) => sum + h.area, 0);
      // Distances are only needed close to the edge, so limit how far they are searched for.
      const local = fill([outer, ...holes] as unknown as Curve[], 40);
      const body = translate(local, c.x, c.y);
      const hemmed = free.area - area > 0.002 * free.area;
      const gained = area - c.area;

      const colourOf = c.colour[spec.kind];
      (Array.isArray(drawn) ? drawn : [drawn]).forEach((form, j) => {
        const placed = translate(form, c.x, c.y);
        const clipped: Form = !hemmed
          ? placed
          : {
              bounds: placed.bounds,
              exact: false,
              steep: placed.steep,
              node: { op: 'clip', body, inset: INSET, of: placed },
              f: (x, y) => {
                const edge = body.f(x, y) + INSET;
                return edge > 3 ? edge : Math.max(edge, placed.f(x, y));
              },
            };
        c.layers.unshift({ form: clipped, color: typeof colourOf === 'string' ? colourOf : colourOf[j % colourOf.length] });
      });

      c.body = body;
      c.area = area;
      // Alone: carry on from the unhindered shape. Together: from the shape as hemmed in.
      c.path = (MODE === 'together' ? outer : free) as unknown as Curve;
      c.done++;
      if (tick >= c.lifespan || gained < tune.minGain) c.growing = false;
    }
    const live = colonies.filter((c) => c.growing).length;
    o.log?.(`tick ${tick}: ${live} growing, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }

  const layers: Layer[] = [
    { form: fill(circle(R + 16)), color: d.rim },
    { form: fill(circle(R)), color: d.agar },
  ];
  for (const c of colonies) {
    layers.push({ form: c.body, color: c.ground });
    layers.push(...c.layers);
  }
  const half = R + 40;
  return { layers, view: { x0: -half, y0: -half, x1: half, y1: half }, background: d.outside };
}

if (import.meta.main) {
  const MODE = (process.env.MODE ?? 'together') as Mode;
  const PICK = process.env.PICK ?? 'a';
  const SIZE = Number(process.env.SIZE ?? 1100);
  const OUT = process.env.OUT; // names the frame's file when animating
  const t0 = Date.now();
  const dish = growDish({
    pick: PICK,
    mode: MODE,
    size: SIZE,
    cell: process.env.CELL === undefined ? undefined : Number(process.env.CELL),
    t: process.env.T === undefined ? null : Number(process.env.T),
    log: console.log,
  });
  mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
  const file = OUT ?? new URL(`../out/colonies-${PICK}-${MODE}.png`, import.meta.url);
  writeFileSync(file, renderPNG(dish.layers, { view: dish.view, width: SIZE, background: dish.background }));
  console.log(`wrote ${OUT ?? `out/colonies-${PICK}-${MODE}.png`} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
