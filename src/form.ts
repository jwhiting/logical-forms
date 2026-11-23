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
}

export type WidthFn = (u: number) => number;

export interface Dashes {
  /** Number of segments the loop is split into. */
  count: number;
  /** Size of each gap, in degrees of the loop (360 = the whole loop). */
  gap: number;
  /** Where the first segment starts, in degrees of the loop. */
  phase?: number;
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
 * A band of some thickness following a curve: the donut, when the curve is a
 * circle. Thickness may vary round the loop, and the loop may be interrupted
 * into segments with butt or round ends.
 */
export function stroke(curve: Curve, opts: StrokeOpts): Form {
  const wf = typeof opts.width === 'number' ? null : opts.width;
  const w0 = typeof opts.width === 'number' ? opts.width : 0;
  const W = (u: number): number => (wf ? Math.max(0, wf(u)) : w0);
  let wmax = w0;
  if (wf) {
    wmax = 0;
    for (let i = 0; i < 720; i++) wmax = Math.max(wmax, W(i / 720));
  }
  const half = wmax / 2;
  const cb = curve.bounds;
  const size = Math.max(cb.x1 - cb.x0, cb.y1 - cb.y0);
  const band = opts.band ?? Math.max(wmax, size * 0.02);
  const maxD = half + band;
  const L = curve.length;
  const hit: Hit = { d: 0, u: 0 };
  const bounds = growBounds(cb, half);

  const dashes = opts.dashes;
  if (!dashes) {
    return {
      bounds,
      exact: false,
      f(x, y) {
        curve.nearest(x, y, hit, maxD);
        if (hit.d === Infinity) return band;
        return hit.d - W(hit.u) / 2;
      },
    };
  }

  const count = Math.max(1, Math.round(dashes.count));
  const period = 1 / count;
  const dashLen = period - dashes.gap / 360;
  if (!(dashLen > 0)) throw new Error('dashes: gaps leave no room for segments');
  const phaseU = (dashes.phase ?? 0) / 360;
  const round = opts.cap === 'round';
  const envelope =
    dashes.affectsContour === false ? stroke(curve, { width: opts.width, band: opts.band }) : undefined;

  // Per segment: how far the solid core is inset at each end, and the cap discs.
  const lo = new Float64Array(count);
  const hi = new Float64Array(count).fill(dashLen);
  const caps = new Float64Array(count * 6); // start x,y,r then end x,y,r
  if (round) {
    for (let k = 0; k < count; k++) {
      const us = phaseU + k * period;
      const ue = us + dashLen;
      const hs = Math.min(W(mod(us, 1)) / 2 / L, dashLen / 2);
      const he = Math.min(W(mod(ue, 1)) / 2 / L, dashLen / 2);
      lo[k] = hs;
      hi[k] = dashLen - he;
      const ps = curve.point(mod(us + hs, 1));
      const pe = curve.point(mod(ue - he, 1));
      caps.set([ps[0], ps[1], Math.min(W(mod(us + hs, 1)) / 2, hs * L)], k * 6);
      caps.set([pe[0], pe[1], Math.min(W(mod(ue - he, 1)) / 2, he * L)], k * 6 + 3);
    }
  }
  const disc = (o: number, x: number, y: number): number =>
    Math.hypot(x - caps[o], y - caps[o + 1]) - caps[o + 2];

  return {
    bounds,
    exact: false,
    envelope,
    f(x, y) {
      curve.nearest(x, y, hit, maxD);
      if (hit.d === Infinity) return band;
      let v = hit.d - W(hit.u) / 2;

      const t = mod(hit.u - phaseU, 1);
      let k = Math.floor(t / period);
      if (k >= count) k = count - 1;
      const tl = t - k * period;
      const next = k + 1 === count ? 0 : k + 1;
      const prev = k === 0 ? count - 1 : k - 1;

      // Signed distance along the loop to this segment's solid core.
      let a: number;
      if (tl < lo[k]) a = Math.min(lo[k] - tl, tl + period - hi[prev]);
      else if (tl > hi[k]) a = Math.min(tl - hi[k], period - tl + lo[next]);
      else a = -Math.min(tl - lo[k], hi[k] - tl);
      v = Math.max(v, a * L);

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
    envelope: form.envelope && offset(form.envelope, d),
    f: (x, y) => form.f(x, y) - d,
  };
}

export function union(...forms: Form[]): Form {
  return {
    bounds: forms.map((f) => f.bounds).reduce(unionBounds),
    exact: false,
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
    f: (x, y) => Math.max(a.f(x, y), b.f(x, y)),
  };
}

export function subtract(a: Form, b: Form): Form {
  return {
    bounds: a.bounds,
    exact: false,
    f: (x, y) => Math.max(a.f(x, y), -b.f(x, y)),
  };
}

export function translate(form: Form, dx: number, dy: number): Form {
  const b = form.bounds;
  return {
    bounds: { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy },
    exact: form.exact,
    envelope: form.envelope && translate(form.envelope, dx, dy),
    f: (x, y) => form.f(x - dx, y - dy),
  };
}
