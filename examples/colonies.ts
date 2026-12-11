// Colonies on a dish. Several layered compositions start at different points
// and grow outward ring by ring. Each colony owns the part of the dish it
// would reach before any other, less a margin, so where two colonies meet
// their rings stop short and a gap of bare dish is left between them. A
// colony also stops at the dish wall, or when it has run out of layers.
// Every colony has its own ground colour, which ends where the colony ends.
//
//   node examples/colonies.ts          renders all five dishes
//   PICK=c node examples/colonies.ts   renders one

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Curve, Form, Layer } from '../src/index.ts';
import { circle, fill, stroke, outline, translate, renderPNG } from '../src/index.ts';
import type { Spec } from './kit.ts';
import { make, reachOf, largest, settings, origin } from './kit.ts';

settings.cell = 1.1; // colonies are large; trace their contours a little coarser

export const R = 720; // dish radius, world units
const GAP = 14; // bare dish left between colonies, and between a colony and the wall
const SIZE = Number(process.env.SIZE ?? 1100); // image width in pixels

/** A small repeatable random source, so a dish renders the same every time. */
export function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (lo: number, hi: number) => lo + (hi - lo) * next(),
    int: (lo: number, hi: number) => lo + Math.floor((hi - lo + 1) * next()),
    pick: <T>(items: T[]): T => items[Math.floor(items.length * next())],
    shuffle: <T>(items: T[]): T[] => {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor((i + 1) * next());
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
export type Random = ReturnType<typeof random>;

/** A colony's colours: its ground, and five inks shared out among the styles. */
export interface Scheme {
  ground: string;
  inks: string[];
}
export const SCHEMES: Record<string, Scheme> = {
  bauhaus: { ground: '#f2e9d8', inks: ['#d62828', '#f6aa1c', '#1d4e89', '#1a1a1a', '#1d4e89'] },
  woodblock: { ground: '#f1e6d0', inks: ['#e76f51', '#e9c46a', '#2a9d8f', '#264653', '#f4a261'] },
  neon: { ground: '#14122b', inks: ['#ff3caa', '#f9c80e', '#2de2e6', '#9d4edd', '#ff6c11'] },
  midcentury: { ground: '#efe6d5', inks: ['#c8553d', '#d9a441', '#2b7a78', '#3d2c2e', '#6b705c'] },
  desert: { ground: '#f3e9dc', inks: ['#577590', '#c1440e', '#8a9a5b', '#5e3023', '#dda15e'] },
  indigo: { ground: '#1d3557', inks: ['#f1faee', '#a8dadc', '#e63946', '#8ecae6', '#ffb703'] },
  forest: { ground: '#283618', inks: ['#fefae0', '#dda15e', '#bc6c25', '#a3b18a', '#e9edc9'] },
  blush: { ground: '#ffe5ec', inks: ['#fb6f92', '#b56576', '#6d597a', '#355070', '#ff8fab'] },
  citrus: { ground: '#fff3b0', inks: ['#e09f3e', '#9e2a2b', '#335c67', '#540b0e', '#f77f00'] },
  ocean: { ground: '#caf0f8', inks: ['#03045e', '#0077b6', '#00b4d8', '#023e8a', '#ff7b00'] },
  plum: { ground: '#3c1642', inks: ['#f6ae2d', '#f26419', '#86bbd8', '#f7ebe8', '#e84855'] },
  slate: { ground: '#2b2d42', inks: ['#edf2f4', '#8d99ae', '#ef233c', '#edf2f4', '#ffd166'] },
  mint: { ground: '#d8f3dc', inks: ['#1b4332', '#40916c', '#2d6a4f', '#081c15', '#e76f51'] },
  bone: { ground: '#faf3e0', inks: ['#7f1d1d', '#b45309', '#1f2937', '#7f1d1d', '#92400e'] },
};

interface Dish {
  seed: number;
  colonies: number;
  outside: string; // around the dish
  agar: string; // the bare dish
  rim: string;
  schemes: string[]; // colony colour schemes, used in turn
}
export const DISHES: Record<string, Dish> = {
  // Pale agar, a mix of light and dark colonies.
  a: { seed: 11, colonies: 6, outside: '#d8d2c4', agar: '#ebe6da', rim: '#b9b1a0', schemes: ['woodblock', 'indigo', 'bauhaus', 'forest', 'blush', 'midcentury'] },
  // A dark dish of bright colonies.
  b: { seed: 23, colonies: 7, outside: '#08080c', agar: '#17171f', rim: '#34344a', schemes: ['neon', 'plum', 'indigo', 'slate', 'forest', 'neon', 'plum'] },
  // Amber agar, warm colonies.
  c: { seed: 37, colonies: 5, outside: '#a9772b', agar: '#e3b45c', rim: '#7a5317', schemes: ['citrus', 'bone', 'desert', 'plum', 'woodblock'] },
  // Blue-grey agar, cool colonies, many small ones.
  d: { seed: 41, colonies: 10, outside: '#5c7480', agar: '#a9bfc9', rim: '#3d5560', schemes: ['ocean', 'mint', 'indigo', 'slate', 'blush', 'ocean', 'bauhaus', 'mint', 'indigo', 'bone'] },
  // Blood agar, pale colonies, few and large.
  e: { seed: 58, colonies: 4, outside: '#2a0a0c', agar: '#7f1d1d', rim: '#4a0f12', schemes: ['bone', 'blush', 'mint', 'citrus'] },
};

/** A random next layer for a colony whose current path has radius about `rho`. */
export function nextSpec(rng: Random, rho: number, previous: Spec['kind'] | null): Spec {
  const girth = 2 * Math.PI * rho;
  for (;;) {
    const kind = rng.pick<Spec['kind']>(['flower', 'keystone', 'keystone', 'necklace', 'necklace', 'sunburst', 'sunburst', 'pinwheel', 'line']);
    if (kind === previous) continue;
    const phase = rng.between(0, 360);
    switch (kind) {
      case 'line':
        return { kind, width: rng.pick([4, 4, 7]) };
      case 'flower': {
        const radius = Math.min(24, Math.max(9, rho * 0.2));
        const most = Math.floor(girth / (2.8 * radius));
        if (most < 1) continue;
        const n = Math.min(most, rng.pick([1, 2, 3, 4, 5, 6, 7, 9]));
        return { kind, at: Array.from({ length: n }, (_, k) => phase + (k * 360) / n), radius, width: 6 };
      }
      case 'keystone':
        return {
          kind, phase, steps: rng.int(7, 12), ratio: rng.between(4, 8), amp: rng.between(16, 34),
          cycles: Math.max(1, Math.min(Math.floor(girth / 70), rng.pick([1, 1, 2, 3, 4, 5]))),
        };
      case 'necklace':
        return {
          kind, phase, steps: rng.int(4, 9), ratio: rng.between(3.5, 7), min: 7, max: rng.between(16, 28),
          cycles: Math.max(1, Math.min(Math.floor(girth / 90), rng.pick([1, 1, 2, 3, 5]))),
        };
      case 'sunburst':
        return { kind, phase, cycles: rng.pick([0, 1, 1, 2, 3, 5, 8]), base: rng.between(7, 13), amp: rng.between(14, 40), pitch: 8 };
      case 'pinwheel':
        return { kind, rings: rng.int(2, 4), count: Math.max(4, Math.round(girth / 44)), turn: rng.between(7, 16), width: 7, spacing: 6 };
    }
  }
}

/**
 * Grow one colony about the origin. `outside(x, y)` is positive where the
 * colony may not go (another colony's ground, or beyond the wall); growth
 * stops once a whole ring's path lies out there.
 */
function grow(rng: Random, scheme: Scheme, outside: (x: number, y: number) => number, maxLayers: number): { layers: Layer[]; extent: Form } {
  const inks = rng.shuffle(scheme.inks);
  const colour = { flower: inks[0], keystone: inks[1], necklace: inks[2], sunburst: inks[3], line: inks[3], pinwheel: [inks[4], inks[0]] };
  const rho0 = rng.between(13, 26);
  const layers: Layer[] = [{ form: fill(circle(rho0 * 0.42)), color: inks[3] }];
  let path: Curve = circle(rho0);
  let rho = rho0;
  let spec = nextSpec(rng, rho, null);
  let extent: Curve = path;
  for (let n = 0; n < maxLayers; n++) {
    const { drawn, next } = make(spec, path);
    (Array.isArray(drawn) ? drawn : [drawn]).forEach((form, j) => {
      const c = colour[spec.kind];
      layers.unshift({ form, color: typeof c === 'string' ? c : c[j % c.length] });
    });
    const following = nextSpec(rng, rho + reachOf(spec) + 12, spec.kind);
    const heal = Math.max(18, 1.25 * reachOf(following));
    const outer = largest(outline(next, { expand: 12, cell: settings.cell, origin, heal }));
    extent = outer as unknown as Curve;
    path = extent;
    rho = Math.sqrt(outer.area / Math.PI);
    let allOut = true;
    for (let k = 0; k < 72 && allOut; k++) {
      const [x, y] = path.point(k / 72);
      if (outside(x, y) < 0) allOut = false;
    }
    if (allOut) break;
    spec = following;
  }
  // Distances are only needed close to the edge, so limit how far they are searched for.
  return { layers, extent: fill(extent, 40) };
}

function dish(name: string): Layer[] {
  const d = DISHES[name];
  const rng = random(d.seed);
  // Starting points: scattered, but not too close to each other or the wall.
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
  // A colony with a head start reaches further before meeting its neighbours,
  // which also makes the borders between colonies curve.
  const reach = (i: number, x: number, y: number) => Math.hypot(x - starts[i].x, y - starts[i].y) - starts[i].head;
  // Some colonies are short-lived and stay small; the rest grow until
  // stopped. The first two are always the growing kind.
  const lifespan = starts.map((_, i) => (i >= 2 && rng.next() < 0.35 ? rng.int(3, 6) : 40));
  const small = lifespan.map((n) => n < 40);
  const footprint: (Form | null)[] = starts.map(() => null); // a finished small colony's ground, in place
  /**
   * Positive where colony i may not go: beyond the wall, on the far side of
   * the border with a growing colony, or within GAP of a finished small
   * colony. A small colony only ever holds its own footprint; the growing
   * ones flow round it.
   */
  const barred = (i: number) => (x: number, y: number) => {
    const mine = reach(i, x, y);
    let m = Math.hypot(x, y) - (R - GAP);
    for (let j = 0; j < starts.length; j++) {
      if (j === i) continue;
      const held = footprint[j];
      const v = held ? GAP - held.f(x, y) : small[i] || !small[j] ? (mine - reach(j, x, y)) / 2 + GAP / 2 : -Infinity;
      if (v > m) m = v;
    }
    return m;
  };
  const clipped = (form: Form, bar: (x: number, y: number) => number): Form => ({
    bounds: form.bounds,
    exact: false,
    steep: form.steep,
    f: (x, y) => {
      const c = bar(x, y);
      return c > 3 ? c : Math.max(c, form.f(x, y));
    },
  });

  const layers: Layer[] = [
    { form: fill(circle(R + 16)), color: d.rim },
    { form: fill(circle(R)), color: d.agar },
  ];
  // Small colonies first, so the growing ones know what to flow round.
  const order = starts.map((_, i) => i).sort((a, b) => Number(small[b]) - Number(small[a]));
  for (const i of order) {
    const s = starts[i];
    const t0 = Date.now();
    const bar = barred(i);
    const colony = grow(rng, SCHEMES[d.schemes[i % d.schemes.length]], (x, y) => bar(x + s.x, y + s.y), lifespan[i]);
    const place = (form: Form) => clipped(translate(form, s.x, s.y), bar);
    if (small[i]) footprint[i] = translate(colony.extent, s.x, s.y);
    layers.push({ form: place(colony.extent), color: SCHEMES[d.schemes[i % d.schemes.length]].ground });
    for (const l of colony.layers) layers.push({ form: place(l.form), color: l.color });
    console.log(`  ${name}: colony ${i + 1}/${starts.length} (${d.schemes[i % d.schemes.length]}, ${small[i] ? 'small' : 'growing'}), ${colony.layers.length} forms, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  return layers;
}

// Only when run directly; other pieces import the parts above.
if (import.meta.main) {
  mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
  for (const name of process.env.PICK ? [process.env.PICK] : Object.keys(DISHES)) {
    const t0 = Date.now();
    const layers = dish(name);
    const half = R + 40;
    const view = { x0: -half, y0: -half, x1: half, y1: half };
    writeFileSync(new URL(`../out/colonies-${name}.png`, import.meta.url), renderPNG(layers, { view, width: SIZE, background: DISHES[name].outside }));
    console.log(`wrote out/colonies-${name}.png in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
}
