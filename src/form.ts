// Forms: regions of the plane, described by a field that is negative inside
// and positive outside. A form is never a polygon; polygons and pixels are
// things you export it to.

import type { Bounds, Curve, Hit } from './curve.ts';
import { mod, TAU } from './curve.ts';

export interface Form {
  /** Negative inside, positive outside. */
  f(x: number, y: number): number;
  /** Conservative box containing everything inside. */
  readonly bounds: Bounds;
  /** True when f is a true signed distance everywhere, so level sets are exact offsets. */
  readonly exact: boolean;
  /**
   * The form that contours are derived from, when that differs from what is
   * drawn. An interrupted stroke whose gaps are only a rendering matter
   * carries its uninterrupted self here.
   */
  readonly envelope?: Form;
  /**
   * True when f can jump: its value may change much faster than distance
   * does, as where a stroke's thickness steps abruptly. Tracing and
   * rendering then sample every point instead of skipping ahead.
   */
  readonly steep?: boolean;
  /**
   * What the form is made of, as data. The field f is the definition; this
   * describes the same thing to an evaluator that cannot call f, such as the
   * GPU sampler in gpu.ts. Forms built by hand may leave it out.
   */
  readonly node?: FieldNode;
}

export type FieldNode =
  | { op: 'fill'; curves: Curve[]; band: number }
  | {
      op: 'stroke';
      curve: Curve;
      /** Thickness at u. */
      W: (u: number) => number;
      /** The thickness when it is constant, else null. */
      flat: number | null;
      outward: boolean;
      inner: number;
      half: number;
      band: number;
      maxD: number;
      /** Signed distance along the loop (in loop units) to the nearest solid core, given u less the first start; null when uninterrupted. */
      along: ((t: number) => number) | null;
      s0: number;
      /** Round caps as x, y, r triples; null when there are none. */
      caps: Float64Array | null;
    }
  | { op: 'circle'; cx: number; cy: number; r: number }
  | { op: 'affine'; of: Form; scale: number; bias: number }
  | { op: 'min' | 'max'; of: Form[] }
  | { op: 'translate'; of: Form; dx: number; dy: number }
  /** A drawn form kept inside a body: edge = body + inset; the result is edge where edge > 3, else max(edge, of). */
  | { op: 'clip'; body: Form; inset: number; of: Form };

export type WidthFn = (u: number) => number;

/** Segments round the loop as [start, length] pairs in degrees (360 = the whole loop). */
export type Pattern = [number, number][];

export interface Dashes {
  /** Regular interruption: number of equal segments the loop is split into. */
  count?: number;
  /** Regular interruption: size of each gap, in degrees of the loop. */
  gap?: number;
  /** Regular interruption: where the first segment starts, in degrees of the loop. */
  phase?: number;
  /** Any other interruption: explicit segments, e.g. from `rhythm`. Takes precedence over count and gap. */
  pattern?: Pattern;
  /**
   * Whether the gaps are part of the form's contour (default true). When
   * false the interruption only affects rendering: contours derived from the
   * form follow the uninterrupted stroke.
   */
  affectsContour?: boolean;
}

export interface StrokeOpts {
  /** Constant thickness, or a function of u in [0, 1). A function must return the same value at 0 and 1. */
  width: number | WidthFn;
  /**
   * Where varying thickness goes. 'both' (default) keeps the band centred on
   * the curve, so thick parts push out and in equally. 'outward' holds the
   * inner edge at a constant distance from the curve (half the minimum width)
   * and puts all the variation on the outer edge.
   */
  variance?: 'both' | 'outward';
  dashes?: Dashes;
  /** How segment ends are finished. Round caps sit inside the segment, so gaps keep their stated size. */
  cap?: 'butt' | 'round';
  /** How far beyond the stroke the field stays accurate. Rarely needs setting. */
  band?: number;
}

const unionBounds = (a: Bounds, b: Bounds): Bounds => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

const growBounds = (b: Bounds, d: number): Bounds => ({
  x0: b.x0 - d,
  y0: b.y0 - d,
  x1: b.x1 + d,
  y1: b.y1 + d,
});

/**
 * The solid region enclosed by one or more loops (even-odd, so a loop inside
 * a loop is a hole). An exact distance field unless `band` limits how far out
 * distances are computed.
 */
export function fill(curves: Curve | Curve[], band = Infinity): Form {
  const list = Array.isArray(curves) ? curves : [curves];
  if (list.length === 0) throw new Error('fill needs at least one curve');
  const hit: Hit = { d: 0, u: 0 };
  const bounds = list.map((c) => c.bounds).reduce(unionBounds);
  return {
    bounds,
    exact: band === Infinity,
    node: { op: 'fill', curves: list, band },
    f(x, y) {
      let d = band;
      let inside = false;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        c.nearest(x, y, hit, d);
        if (hit.d < d) d = hit.d;
        if (c.inside(x, y)) inside = !inside;
      }
      return inside ? -d : d;
    },
  };
}

/** A sinusoidal thickness that wraps cleanly: `cycles` must be a whole number. */
export function wave(opts: { base: number; amp: number; cycles: number; phase?: number }): WidthFn {
  const { base, amp, cycles } = opts;
  const ph = ((opts.phase ?? 0) / 360) * TAU;
  return (u) => base + amp * Math.sin(u * cycles * TAU + ph);
}

/**
 * A thickness that only ever adds to its base: it swells from `base` up to
 * `base + amp` and back, `cycles` times round the loop.
 */
export function swell(opts: { base: number; amp: number; cycles: number; phase?: number }): WidthFn {
  const { base, amp, cycles } = opts;
  const ph = ((opts.phase ?? 0) / 360) * TAU;
  return (u) => base + (amp * (1 + Math.sin(u * cycles * TAU + ph))) / 2;
}

/** Equal segments separated by equal gaps. */
export function regular(opts: { count: number; gap: number; phase?: number }): Pattern {
  const count = Math.max(1, Math.round(opts.count));
  const period = 360 / count;
  const out: Pattern = [];
  for (let k = 0; k < count; k++) out.push([(opts.phase ?? 0) + k * period, period - opts.gap]);
  return out;
}

/**
 * Segments whose lengths oscillate: long, shorter, shorter still, down to
 * very short, then progressively back out to long. Gaps stay constant.
 *
 * - cycles: how many long-short-long oscillations fit round the loop.
 * - steps: how many segments it takes to get from longest to shortest.
 * - ratio: longest segment length divided by shortest.
 * - gap: degrees between segments.
 * - phase: where the first (longest) segment starts.
 */
export function rhythm(opts: { cycles: number; steps: number; ratio: number; gap: number; phase?: number }): Pattern {
  const cycles = Math.max(1, Math.round(opts.cycles));
  const steps = Math.max(2, Math.round(opts.steps));
  const weights: number[] = [];
  for (let j = 0; j < steps; j++) weights.push(Math.pow(opts.ratio, 1 - j / (steps - 1)));
  for (let j = steps - 2; j >= 1; j--) weights.push(weights[j]);
  const span = 360 / cycles;
  const room = span - weights.length * opts.gap;
  if (!(room > 0)) throw new Error('rhythm: gaps leave no room for segments');
  const scale = room / weights.reduce((a, b) => a + b, 0);
  const out: Pattern = [];
  for (let c = 0; c < cycles; c++) {
    let at = (opts.phase ?? 0) + c * span;
    for (const w of weights) {
      out.push([at, w * scale]);
      at += w * scale + opts.gap;
    }
  }
  return out;
}

/**
 * How frequent a pattern's interruptions are at each point round the loop,
 * from 0 where its segments are longest to 1 where they are shortest. Use it
 * to drive thickness, e.g. `(u) => base + amp * f(u)`. A regular pattern is
 * equally frequent everywhere and gives 0.
 */
export function frequency(pattern: Pattern): WidthFn {
  const n = pattern.length;
  if (n < 2) return () => 0;
  const s0 = pattern[0][0];
  const centre: number[] = [];
  const val: number[] = [];
  for (let k = 0; k < n; k++) {
    const next = k + 1 < n ? pattern[k + 1][0] : s0 + 360;
    centre.push((pattern[k][0] - s0 + pattern[k][1] / 2) / 360);
    val.push(-Math.log(next - pattern[k][0]));
  }
  const lo = Math.min(...val);
  const hi = Math.max(...val);
  if (hi - lo < 1e-9) return () => 0;
  for (let k = 0; k < n; k++) val[k] = (val[k] - lo) / (hi - lo);
  // Slope at each centre, from its neighbours either side (wrapping round).
  const slope: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k + n - 1) % n;
    const b = (k + 1) % n;
    const ca = k === 0 ? centre[a] - 1 : centre[a];
    const cb = k === n - 1 ? centre[b] + 1 : centre[b];
    slope.push(cb > ca ? (val[b] - val[a]) / (cb - ca) : 0);
  }
  return (u) => {
    const t = mod(u - s0 / 360, 1);
    let k = -1;
    for (let a = 0, b = n - 1; a <= b; ) {
      const m = (a + b) >> 1;
      if (centre[m] <= t) {
        k = m;
        a = m + 1;
      } else b = m - 1;
    }
    const i0 = k < 0 ? n - 1 : k;
    const i1 = (i0 + 1) % n;
    const c0 = k < 0 ? centre[n - 1] - 1 : centre[i0];
    const c1 = k < 0 ? centre[0] : i0 === n - 1 ? centre[0] + 1 : centre[i1];
    const h = c1 - c0;
    if (!(h > 0)) return val[i0];
    // Smooth curve through the segment centres (cubic Hermite), so the
    // profile has no corners: its slope is continuous everywhere, and it is
    // flat at the busiest and quietest points.
    const f = (t - c0) / h;
    const f2 = f * f;
    const f3 = f2 * f;
    const v =
      (2 * f3 - 3 * f2 + 1) * val[i0] +
      (f3 - 2 * f2 + f) * h * slope[i0] +
      (-2 * f3 + 3 * f2) * val[i1] +
      (f3 - f2) * h * slope[i1];
    return v < 0 ? 0 : v > 1 ? 1 : v;
  };
}

/**
 * A band of some thickness following a curve: the donut, when the curve is a
 * circle. Thickness may vary round the loop, and the loop may be interrupted
 * into segments with butt or round ends.
 */
export function stroke(curve: Curve, opts: StrokeOpts): Form {
  const wf = typeof opts.width === 'number' ? null : opts.width;
  const w0 = typeof opts.width === 'number' ? opts.width : 0;
  const W = (u: number): number => (wf ? Math.max(0, wf(u)) : w0);
  let wmax = w0;
  let wmin = w0;
  let jump = 0;
  if (wf) {
    wmax = 0;
    wmin = Infinity;
    let last = W(719 / 720);
    for (let i = 0; i < 720; i++) {
      const w = W(i / 720);
      wmax = Math.max(wmax, w);
      wmin = Math.min(wmin, w);
      jump = Math.max(jump, Math.abs(w - last));
      last = w;
    }
  }
  // Thickness that changes by more than twice the distance travelled.
  const steep = jump > (2 * curve.length) / 720;
  const outward = opts.variance === 'outward' && wf !== null;
  // Inner half-width is fixed in outward mode; the outer half takes the rest.
  const inner = wmin / 2;
  const half = outward ? wmax - inner : wmax / 2;
  /** Field of the uninterrupted band, given the nearest-point hit for (x, y). */
  const bandField = (x: number, y: number): number => {
    if (!outward) return hit.d - W(hit.u) / 2;
    return curve.inside(x, y) ? hit.d - inner : hit.d - (W(hit.u) - inner);
  };
  const cb = curve.bounds;
  const size = Math.max(cb.x1 - cb.x0, cb.y1 - cb.y0);
  const band = opts.band ?? Math.max(wmax, size * 0.02);
  const maxD = half + band;
  const L = curve.length;
  const hit: Hit = { d: 0, u: 0 };
  const bounds = growBounds(cb, half);

  const plain = { op: 'stroke' as const, curve, W, flat: wf ? null : w0, outward, inner, half, band, maxD };
  const dashes = opts.dashes;
  if (!dashes) {
    return {
      bounds,
      exact: false,
      steep,
      node: { ...plain, along: null, s0: 0, caps: null },
      f(x, y) {
        curve.nearest(x, y, hit, maxD);
        if (hit.d === Infinity) return band;
        return bandField(x, y);
      },
    };
  }

  const pattern = dashes.pattern ?? regular({ count: dashes.count ?? 1, gap: dashes.gap ?? 0, phase: dashes.phase });
  const count = pattern.length;
  const s0 = pattern[0][0] / 360;
  // Per segment, in loop units relative to the first start: start, length, distance to the next start.
  const S = new Float64Array(count);
  const D = new Float64Array(count);
  const P = new Float64Array(count);
  for (let k = 0; k < count; k++) {
    S[k] = pattern[k][0] / 360 - s0;
    D[k] = pattern[k][1] / 360;
  }
  for (let k = 0; k < count; k++) {
    P[k] = (k + 1 < count ? S[k + 1] : 1) - S[k];
    if (!(D[k] > 0) || D[k] > P[k] + 1e-12) throw new Error('dashes: segments must be positive, ordered and not overlap');
  }
  const round = opts.cap === 'round';
  const envelope =
    dashes.affectsContour === false ? stroke(curve, { width: opts.width, variance: opts.variance, band: opts.band }) : undefined;

  // A round cap is a disc spanning the band. In outward mode the band is not
  // centred on the curve, so the disc is shifted outward along the normal.
  const capAt = (u: number, reach: number): [number, number, number] => {
    const um = mod(u, 1);
    const w = W(um);
    let [x, y] = curve.point(um);
    if (outward) {
      const e = 0.5 / L;
      const a = curve.point(mod(um - e, 1));
      const b = curve.point(mod(um + e, 1));
      const tx = b[0] - a[0];
      const ty = b[1] - a[1];
      const tl = Math.hypot(tx, ty) || 1;
      const shift = w / 2 - inner;
      x += (ty / tl) * shift;
      y -= (tx / tl) * shift;
    }
    return [x, y, Math.min(w / 2, reach)];
  };

  // Per segment: how far the solid core is inset at each end, and the cap discs.
  const lo = new Float64Array(count);
  const hi = D.slice();
  const caps = new Float64Array(count * 6); // start x,y,r then end x,y,r
  if (round) {
    for (let k = 0; k < count; k++) {
      const us = s0 + S[k];
      const ue = us + D[k];
      // The cap's radius is half the band's thickness at the cap's own
      // centre, which is inset from the segment end by that same radius;
      // a few rounds settle it when thickness varies along the segment.
      let hs = Math.min(W(mod(us, 1)) / 2 / L, D[k] / 2);
      let he = Math.min(W(mod(ue, 1)) / 2 / L, D[k] / 2);
      for (let it = 0; it < 6; it++) {
        hs = Math.min(W(mod(us + hs, 1)) / 2 / L, D[k] / 2);
        he = Math.min(W(mod(ue - he, 1)) / 2 / L, D[k] / 2);
      }
      lo[k] = hs;
      hi[k] = D[k] - he;
      caps.set(capAt(us + hs, hs * L), k * 6);
      caps.set(capAt(ue - he, he * L), k * 6 + 3);
    }
  }
  const disc = (o: number, x: number, y: number): number =>
    Math.hypot(x - caps[o], y - caps[o + 1]) - caps[o + 2];

  // Which segment t falls in (t is u less the first start, wrapped).
  const segmentAt = (t: number): number => {
    let k = 0;
    for (let a = 0, b = count - 1; a <= b; ) {
      const m = (a + b) >> 1;
      if (S[m] <= t) {
        k = m;
        a = m + 1;
      } else b = m - 1;
    }
    return k;
  };
  // Signed distance along the loop to the nearest segment's solid core.
  const alongOf = (t: number, k: number): number => {
    const tl = t - S[k];
    const next = k + 1 === count ? 0 : k + 1;
    const prev = k === 0 ? count - 1 : k - 1;
    if (tl < lo[k]) return Math.min(lo[k] - tl, tl + P[prev] - hi[prev]);
    if (tl > hi[k]) return Math.min(tl - hi[k], P[k] - tl + lo[next]);
    return -Math.min(tl - lo[k], hi[k] - tl);
  };

  return {
    bounds,
    exact: false,
    steep,
    envelope,
    node: { ...plain, along: (t) => alongOf(t, segmentAt(t)), s0, caps: round ? caps : null },
    f(x, y) {
      curve.nearest(x, y, hit, maxD);
      if (hit.d === Infinity) return band;
      let v = bandField(x, y);

      const t = mod(hit.u - s0, 1);
      const k = segmentAt(t);
      const next = k + 1 === count ? 0 : k + 1;
      const prev = k === 0 ? count - 1 : k - 1;
      v = Math.max(v, alongOf(t, k) * L);

      if (round) {
        v = Math.min(v, disc(k * 6, x, y), disc(k * 6 + 3, x, y), disc(next * 6, x, y), disc(prev * 6 + 3, x, y));
      }
      return v;
    },
  };
}

/**
 * Shift the level of the field. For an exact form this is a true expansion
 * (positive) or contraction (negative) of its contour. For anything else use
 * `expand`, which re-derives the contour first.
 */
export function offset(form: Form, d: number): Form {
  return {
    bounds: growBounds(form.bounds, Math.max(d, 0)),
    exact: form.exact,
    node: { op: 'affine', of: form, scale: 1, bias: -d },
    envelope: form.envelope && offset(form.envelope, d),
    f: (x, y) => form.f(x, y) - d,
  };
}

export function union(...forms: Form[]): Form {
  return {
    bounds: forms.map((f) => f.bounds).reduce(unionBounds),
    exact: false,
    steep: forms.some((f) => f.steep),
    node: { op: 'min', of: forms },
    envelope: forms.some((f) => f.envelope) ? union(...forms.map((f) => f.envelope ?? f)) : undefined,
    f(x, y) {
      let v = Infinity;
      for (let i = 0; i < forms.length; i++) {
        const b = forms[i].bounds;
        // Outside a member's bounds its field is positive; skip the evaluation when it cannot win.
        const out = Math.max(b.x0 - x, x - b.x1, b.y0 - y, y - b.y1);
        if (out > 0 && out >= v) continue;
        const s = forms[i].f(x, y);
        if (s < v) v = s;
      }
      return v;
    },
  };
}

export function intersect(a: Form, b: Form): Form {
  return {
    bounds: {
      x0: Math.max(a.bounds.x0, b.bounds.x0),
      y0: Math.max(a.bounds.y0, b.bounds.y0),
      x1: Math.min(a.bounds.x1, b.bounds.x1),
      y1: Math.min(a.bounds.y1, b.bounds.y1),
    },
    exact: false,
    steep: a.steep || b.steep,
    node: { op: 'max', of: [a, b] },
    f: (x, y) => Math.max(a.f(x, y), b.f(x, y)),
  };
}

export function subtract(a: Form, b: Form): Form {
  return {
    bounds: a.bounds,
    exact: false,
    steep: a.steep || b.steep,
    node: { op: 'max', of: [a, { bounds: b.bounds, exact: false, f: (x, y) => -b.f(x, y), node: { op: 'affine', of: b, scale: -1, bias: 0 } }] },
    f: (x, y) => Math.max(a.f(x, y), -b.f(x, y)),
  };
}

export function translate(form: Form, dx: number, dy: number): Form {
  const b = form.bounds;
  return {
    bounds: { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy },
    exact: form.exact,
    steep: form.steep,
    node: { op: 'translate', of: form, dx, dy },
    envelope: form.envelope && translate(form.envelope, dx, dy),
    f: (x, y) => form.f(x - dx, y - dy),
  };
}
