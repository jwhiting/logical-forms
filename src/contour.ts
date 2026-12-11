// Derivation: every form has a contour, the contour can be expanded, and the
// result is a curve again, ready to be filled, stroked, modulated or
// interrupted like any other.

import { PolyCurve } from './curve.ts';
import type { Form } from './form.ts';
import { fill } from './form.ts';

export interface ContourOpts {
  /** Which level of the field to trace. 0 is the form's own edge. */
  level?: number;
  /** Sampling cell size in world units. Features thinner than this can be lost. Default: 1/400 of the extent. */
  cell?: number;
  /** Reference point that fixes where u = 0 falls on each loop. */
  origin?: [number, number];
}

/**
 * How far beyond a tile's own reach the field must be before the tile is
 * skipped. 1 would be exact for a true distance field; thickness that varies
 * along a stroke makes a field change a little faster than distance, so
 * leave room: at 3 the colonies render pixel-identical to sampling every
 * point (at 1.5 a few pixels differ). Set to Infinity to sample every point.
 */
const SKIP_MARGIN = Number(process.env.SKIP_MARGIN ?? 3);

/**
 * Something that can give a form's field at every point of a grid at once,
 * accurate wherever its magnitude is within `need` (see gpu.ts). When one is
 * set, contours are traced from its samples: vertices are placed by straight
 * interpolation between grid points instead of being refined against f.
 * Grids given to a sampler have an even number of columns.
 */
export type GridSampler = (
  form: Form,
  grid: { x0: number; y0: number; cell: number; nx: number; ny: number },
  need: number,
  /** The level being traced. The samples returned are of field minus level, in any fixed positive scale. */
  level: number,
) => Sampled;

export interface Sampled {
  /** nx * ny samples, row by row. Samples on the grid's border must already be positive. */
  v: Float32Array | Int16Array;
  /**
   * Optionally, which parts of the grid the level passes through, so the rest
   * need not be looked at: one flag per tile of `across` by `up` cells, at
   * flags[(tj * perRow + ti) * stride], non-zero where something crosses.
   */
  tiles?: { flags: Uint8Array; perRow: number; stride: number; across: number; up: number };
}
let sampler: GridSampler | null = null;
/** Vertex numbers by edge id, -1 where unused. Shared between traces so that it is not allocated afresh for each. */
let numberOf = new Int32Array(0);
export function useSampler(s: GridSampler | null): void {
  sampler = s;
}

/**
 * Trace the loops where the form's field crosses `level`. Loops come back
 * largest first, each marked as a solid boundary or a hole.
 */
export function contours(form: Form, opts: ContourOpts = {}): PolyCurve[] {
  const level = opts.level ?? 0;
  const b = form.bounds;
  const grow = Math.max(level, 0);
  const span = Math.max(b.x1 - b.x0, b.y1 - b.y0) + 2 * grow;
  const cell = opts.cell ?? span / 400;
  const x0 = b.x0 - grow - 2 * cell;
  const y0 = b.y0 - grow - 2 * cell;
  let nx = Math.ceil((b.x1 + grow + 2 * cell - x0) / cell) + 1;
  if (sampler && form.node) nx += nx & 1;
  const ny = Math.ceil((b.y1 + grow + 2 * cell - y0) / cell) + 1;

  // Sample the field on the grid. Only samples near the level being traced
  // matter; the rest just need the right sign. So the grid is taken a tile at
  // a time: one sample at the tile's centre, and if that says the level is
  // further away than the tile reaches, the whole tile takes its sign and is
  // skipped. A field never changes faster than distance does (with a margin
  // for those that slightly do), so nothing can cross inside a skipped tile.
  const TILE = 4;
  const reach = form.steep ? Infinity : TILE * cell * Math.SQRT1_2 * SKIP_MARGIN;
  const sampled = sampler && form.node ? sampler(form, { x0, y0, cell, nx, ny }, Math.abs(level) + 2 * cell, level) : null;
  // Samples from a sampler are used as they come: already less the level, and only their signs and ratios matter.
  const v = sampled?.v ?? new Float64Array(nx * ny);
  for (let tj = 0; !sampled && tj < ny; tj += TILE) {
    for (let ti = 0; ti < nx; ti += TILE) {
      const i1 = Math.min(nx, ti + TILE);
      const j1 = Math.min(ny, tj + TILE);
      const centre = form.f(x0 + (ti + (TILE - 1) / 2) * cell, y0 + (tj + (TILE - 1) / 2) * cell) - level;
      const skip = Math.abs(centre) > reach;
      for (let j = tj; j < j1; j++) {
        for (let i = ti; i < i1; i++) {
          let s = skip ? centre : form.f(x0 + i * cell, y0 + j * cell) - level;
          if (s === 0) s = 1e-12;
          v[j * nx + i] = s;
        }
      }
    }
  }
  // The border counts as outside. (A sampler has seen to that already.)
  if (!sampled) {
    for (let i = 0; i < nx; i++) v[i] = v[(ny - 1) * nx + i] = 1;
    for (let j = 0; j < ny; j++) v[j * nx] = v[j * nx + nx - 1] = 1;
  }

  // Marching squares. Vertices live on grid edges: id = 2k for the edge going
  // +x from sample k, 2k + 1 for the edge going +y. Each vertex gets a number
  // in the order it is first met, and has at most two neighbours.
  if (numberOf.length < 2 * nx * ny) numberOf = new Int32Array(2 * nx * ny).fill(-1);
  const ids: number[] = [];
  const first: number[] = [];
  const second: number[] = [];
  const number = (id: number): number => {
    let m = numberOf[id];
    if (m < 0) {
      m = numberOf[id] = ids.length;
      ids.push(id);
      first.push(-1);
      second.push(-1);
    }
    return m;
  };
  const link = (a: number, c: number) => {
    const ma = number(a);
    const mc = number(c);
    if (first[ma] < 0) first[ma] = mc;
    else second[ma] = mc;
    if (first[mc] < 0) first[mc] = ma;
    else second[mc] = ma;
  };
  /** March the cells of columns i0 to i1 and rows j0 to j1 (ends excluded). */
  const march = (i0: number, i1: number, j0: number, j1: number) => {
  for (let j = j0; j < j1; j++) {
    let k = j * nx + i0;
    let a = v[k] < 0;
    let d = v[k + nx] < 0;
    for (let i = i0; i < i1; i++, k++) {
      const bb = v[k + 1] < 0;
      const c = v[k + nx + 1] < 0;
      if (a === bb && d === c && a === d) continue; // nothing crosses this cell; a and d already hold the next cell's left side
      const bottom = a !== bb;
      const right = bb !== c;
      const top = d !== c;
      const left = a !== d;
      const n = +bottom + +right + +top + +left;
      const eb = 2 * k;
      const er = 2 * (k + 1) + 1;
      const et = 2 * (k + nx);
      const el = 2 * k + 1;
      if (n === 2) {
        const e0 = bottom ? eb : right ? er : top ? et : el;
        const e1 = left ? el : top ? et : right ? er : eb;
        link(e0, e1);
      } else {
        // Saddle: the centre decides which pair of corners is connected.
        const centre = sampled
          ? v[k] + v[k + 1] + v[k + nx] + v[k + nx + 1] < 0
          : form.f(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell) - level < 0;
        if (centre === a) {
          link(eb, er);
          link(et, el);
        } else {
          link(eb, el);
          link(er, et);
        }
      }
      a = bb;
      d = c;
    }
  }
  };
  const tiles = sampled?.tiles;
  if (!tiles) march(0, nx - 1, 0, ny - 1);
  else {
    for (let tj = 0; tj * tiles.up < ny - 1; tj++) {
      for (let ti = 0; ti * tiles.across < nx - 1; ti++) {
        if (tiles.flags[(tj * tiles.perRow + ti) * tiles.stride] === 0) continue;
        march(ti * tiles.across, Math.min(nx - 1, (ti + 1) * tiles.across), tj * tiles.up, Math.min(ny - 1, (tj + 1) * tiles.up));
      }
    }
  }

  // Place a vertex on its edge, refining against the real field.
  const vertex = (id: number): [number, number] => {
    const k = id >> 1;
    const vert = id & 1;
    const i = k % nx;
    const j = (k - i) / nx;
    const ax = x0 + i * cell;
    const ay = y0 + j * cell;
    let va = v[k];
    let vb = v[vert ? k + nx : k + 1];
    let ta = 0;
    let tb = 1;
    let t = 0.5;
    for (let it = 0; it < (sampled ? 0 : 4); it++) {
      t = ta + ((tb - ta) * va) / (va - vb);
      const fm = form.f(vert ? ax : ax + t * cell, vert ? ay + t * cell : ay) - level;
      if (fm === 0) break;
      if (fm < 0 === va < 0) {
        ta = t;
        va = fm;
      } else {
        tb = t;
        vb = fm;
      }
      t = ta + ((tb - ta) * va) / (va - vb);
    }
    if (sampled) t = va / (va - vb);
    return vert ? [ax, ay + t * cell] : [ax + t * cell, ay];
  };

  // Walk the links into closed loops.
  const seen = new Uint8Array(ids.length);
  const loops: PolyCurve[] = [];
  for (let start = 0; start < ids.length; start++) {
    if (seen[start]) continue;
    const pts: number[] = [];
    let prev = -1;
    let cur = start;
    while (!seen[cur]) {
      seen[cur] = 1;
      const p = vertex(ids[cur]);
      pts.push(p[0], p[1]);
      const nxt = first[cur] !== prev ? first[cur] : second[cur];
      if (nxt < 0) break;
      prev = cur;
      cur = nxt;
    }
    if (pts.length < 6) continue;
    try {
      loops.push(new PolyCurve(pts, { origin: opts.origin }));
    } catch {
      // Degenerate sliver; nothing to keep.
    }
  }

  for (let m = 0; m < ids.length; m++) numberOf[ids[m]] = -1; // leave the shared table clean for the next trace

  // A loop nested inside an odd number of others bounds a hole.
  for (const loop of loops) {
    let depth = 0;
    for (const other of loops) {
      if (other !== loop && other.inside(loop.pts[0], loop.pts[1])) depth++;
    }
    loop.hole = depth % 2 === 1;
  }
  loops.sort((p, q) => q.area - p.area);
  return loops;
}

export interface OutlineOpts {
  /** Distance to push the contour outward (negative pulls it inward). */
  expand?: number;
  cell?: number;
  origin?: [number, number];
  /** Keep only the outer extent, ignoring holes. Default true. */
  outer?: boolean;
  /**
   * Heal creases: any inward dip tighter than this radius comes back as a
   * smooth arc of this radius. Bumps and gentler dips are left exactly as
   * they were. Done by expanding this much too far and pulling back.
   */
  heal?: number;
}

/**
 * The contour of a form as curves, optionally expanded. Expansion is a true
 * offset: corners round off by the expansion distance and nearby parts merge.
 * A form with an `envelope` is outlined by that instead of by what it draws.
 */
export function outline(shown: Form, opts: OutlineOpts = {}): PolyCurve[] {
  // Contours come from the envelope when the form's interruptions are render-only.
  const form = shown.envelope ?? shown;
  const amount = opts.expand ?? 0;
  const outer = opts.outer ?? true;
  const keep = (loops: PolyCurve[]) => (outer ? loops.filter((l) => !l.hole) : loops);
  const trace = { cell: opts.cell, origin: opts.origin };

  if (amount === 0) return keep(contours(form, trace));
  if (form.exact && !outer) return contours(form, { ...trace, level: amount });

  const base = keep(contours(form, trace));
  if (base.length === 0) return [];
  const cell = opts.cell ?? 0;
  const heal = Math.max(0, opts.heal ?? 0);
  const solid = fill(base, (Math.abs(amount) + heal) * 1.5 + 4 * cell + 1e-6);
  const far = keep(contours(solid, { ...trace, level: amount + heal }));
  if (heal === 0 || far.length === 0) return far;
  const overshoot = fill(far, heal * 1.5 + 4 * cell + 1e-6);
  return keep(contours(overshoot, { ...trace, level: -heal }));
}

/**
 * How tight the tightest inward dip of a loop is, as a radius of curvature.
 * Infinity for a loop with no dips; near zero for a crease. Measured over
 * chords of about `spacing` units, so features smaller than that are averaged.
 */
export function dipRadius(curve: PolyCurve, spacing = 8): number {
  const n = Math.max(8, Math.round(curve.length / spacing));
  const chord = curve.length / n;
  let tightest = Infinity;
  let [px, py] = curve.point((n - 1) / n);
  let [cx, cy] = curve.point(0);
  for (let k = 1; k <= n; k++) {
    const [nx, ny] = curve.point(k / n);
    const ax = cx - px;
    const ay = cy - py;
    const bx = nx - cx;
    const by = ny - cy;
    const cross = ax * by - ay * bx;
    // Loops run counter-clockwise, so a clockwise turn is an inward dip.
    if (cross < 0) {
      const angle = Math.atan2(-cross, ax * bx + ay * by);
      if (angle > 0) tightest = Math.min(tightest, chord / angle);
    }
    px = cx;
    py = cy;
    cx = nx;
    cy = ny;
  }
  return tightest;
}

/** A new solid form whose edge is the expanded contour of another. */
export function expand(form: Form, amount: number, opts: Omit<OutlineOpts, 'expand'> = {}): Form {
  return fill(outline(form, { ...opts, expand: amount }));
}
