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
import type { Curve, Form, Layer, PolyCurve } from '../src/index.ts';
import { circle, fill, intersect, contours, outline, translate, renderPNG } from '../src/index.ts';
import type { Spec } from './kit.ts';
import { make, reachOf, largest, settings, origin } from './kit.ts';
import { R, random, SCHEMES, DISHES, nextSpec } from './colonies.ts';



type Mode = 'straight' | 'arrival' | 'together';
const MODE = (process.env.MODE ?? 'together') as Mode;
const PICK = process.env.PICK ?? 'a';
const SIZE = Number(process.env.SIZE ?? 1100);
// Contours are traced on a grid matched to the image: about half a pixel.
// A smaller image is traced more coarsely, which is where most of the time goes.
settings.cell = Number(process.env.CELL ?? (1.2 * 1100) / SIZE);
const GAP = 6; // bare dish kept between two colonies' grounds
const INSET = 5; // rings stop this far inside their colony's ground where it is hemmed in
const MAX_TICKS = 60;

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
  spec: Spec;
  body: Form; // the ground it holds so far, in dish coordinates
  area: number;
  layers: Layer[]; // in dish coordinates, innermost last
}

const d = DISHES[PICK];
const rng = random(d.seed);
const apart = (1.15 * R) / Math.sqrt(d.colonies);
const starts: { x: number; y: number; head: number }[] = [];
for (let tries = 0; starts.length < d.colonies && tries < 20000; tries++) {
  const r = (R - 130) * Math.sqrt(rng.next());
  const a = rng.between(0, 2 * Math.PI);
  const x = r * Math.cos(a);
  const y = r * Math.sin(a);
  const need = tries < 10000 ? apart : apart * 0.7;
  if (starts.every((s) => Math.hypot(s.x - x, s.y - y) >= need)) starts.push({ x, y, head: rng.between(0, 0.3 * apart) });
}

const colonies: Colony[] = starts.map((s, i) => {
  // Each colony has its own random source, so it makes the same choices in every mode.
  const own = random(d.seed * 1000 + i);
  const scheme = SCHEMES[d.schemes[i % d.schemes.length]];
  const inks = own.shuffle(scheme.inks);
  const rho = own.between(13, 26);
  return {
    ...s,
    rng: own,
    colour: { flower: inks[0], keystone: inks[1], necklace: inks[2], sunburst: inks[3], line: inks[3], pinwheel: [inks[4], inks[0]] },
    ground: scheme.ground,
    lifespan: i >= 2 && own.next() < 0.35 ? own.int(3, 6) : MAX_TICKS,
    growing: true,
    path: circle(rho),
    spec: nextSpec(own, rho, null),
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
    const { drawn, next } = make(c.spec, c.path);
    const rho = Math.sqrt(c.area / Math.PI);
    const following = nextSpec(c.rng, rho + reachOf(c.spec) + 12, c.spec.kind);
    const heal = Math.max(18, 1.25 * reachOf(following));
    // Where the colony would get to this tick if nothing stood in its way...
    const free = largest(outline(next, { expand: 12, cell: settings.cell, origin, heal }));
    // ...and what it actually gets: that, less what is barred.
    const bar = barred(i);
    const dishBox = { x0: -R - c.x, y0: -R - c.y, x1: R - c.x, y1: R - c.y };
    const allowed: Form = { bounds: dishBox, exact: false, f: (x, y) => bar(x + c.x, y + c.y) };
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

    const colourOf = c.colour[c.spec.kind];
    (Array.isArray(drawn) ? drawn : [drawn]).forEach((form, j) => {
      const placed = translate(form, c.x, c.y);
      const clipped: Form = !hemmed
        ? placed
        : {
            bounds: placed.bounds,
            exact: false,
            steep: placed.steep,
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
    c.spec = following;
    if (tick >= c.lifespan || gained < 250) c.growing = false;
  }
  const live = colonies.filter((c) => c.growing).length;
  console.log(`tick ${tick}: ${live} growing, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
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
const view = { x0: -half, y0: -half, x1: half, y1: half };
mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
const file = `colonies-${PICK}-${MODE}.png`;
writeFileSync(new URL(`../out/${file}`, import.meta.url), renderPNG(layers, { view, width: SIZE, background: d.outside }));
console.log(`wrote out/${file} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
