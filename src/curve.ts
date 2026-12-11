// Curves: closed loops parameterised by u in [0, 1).
//
// u is the "angle" of the loop: u = 0.25 is a quarter of the way round. For a
// circle that is exactly 90 degrees; for any other loop it is a quarter of the
// arc length. Anything that must wrap coherently (thickness modulation,
// interruptions) is expressed as a function of u.
//
// World convention: y points up, loops run counter-clockwise, u = 0 sits on
// the +x side of the loop.

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Result of a nearest-point query: unsigned distance and loop parameter. */
export interface Hit {
  d: number;
  u: number;
}

export interface Curve {
  readonly length: number;
  readonly bounds: Bounds;
  point(u: number): [number, number];
  /** Writes the nearest point on the curve into `hit`. d = Infinity if nothing lies within maxDist. */
  nearest(x: number, y: number, hit: Hit, maxDist?: number): void;
  inside(x: number, y: number): boolean;
}

export const TAU = Math.PI * 2;
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** An exact circle. Never approximated until something derives a contour from it. */
export class Circle implements Curve {
  readonly r: number;
  readonly cx: number;
  readonly cy: number;
  readonly length: number;
  readonly bounds: Bounds;

  constructor(r: number, cx = 0, cy = 0) {
    this.r = r;
    this.cx = cx;
    this.cy = cy;
    this.length = TAU * r;
    this.bounds = { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r };
  }

  point(u: number): [number, number] {
    const a = u * TAU;
    return [this.cx + this.r * Math.cos(a), this.cy + this.r * Math.sin(a)];
  }

  nearest(x: number, y: number, hit: Hit, maxDist = Infinity): void {
    const dx = x - this.cx;
    const dy = y - this.cy;
    const d = Math.abs(Math.hypot(dx, dy) - this.r);
    if (d > maxDist) {
      hit.d = Infinity;
      return;
    }
    hit.d = d;
    hit.u = mod(Math.atan2(dy, dx) / TAU, 1);
  }

  inside(x: number, y: number): boolean {
    return Math.hypot(x - this.cx, y - this.cy) < this.r;
  }
}

export interface PolyOpts {
  /** u = 0 is placed at the vertex closest to the +x direction from this point. Default: centre of the bounds. */
  origin?: [number, number];
}

/**
 * A closed polyline loop. This is what a derived contour becomes, and what
 * polygon primitives are. Nearest-point and inside queries are accelerated
 * with a uniform grid so it can be used as a field at raster resolution.
 */
export class PolyCurve implements Curve {
  /** Flat x,y pairs, counter-clockwise, no repeated closing vertex. */
  readonly pts: Float64Array;
  readonly n: number;
  readonly length: number;
  readonly bounds: Bounds;
  readonly area: number;
  /** Set by contour extraction: true when this loop bounds a hole rather than a solid. */
  hole = false;

  private cum: Float64Array;
  private indexed = false;
  private cs = 1;
  private nx = 1;
  private ny = 1;
  private cellStart = new Int32Array(0);
  private cellSegs = new Int32Array(0);
  private rowStart = new Int32Array(0);
  private rowSegs = new Int32Array(0);
  private bt = 0;

  constructor(points: ArrayLike<number>, opts: PolyOpts = {}) {
    // Drop repeated points.
    const clean: number[] = [];
    const m = points.length >> 1;
    for (let i = 0; i < m; i++) {
      const x = points[2 * i];
      const y = points[2 * i + 1];
      const k = clean.length;
      if (k >= 2 && clean[k - 2] === x && clean[k - 1] === y) continue;
      clean.push(x, y);
    }
    while (
      clean.length >= 4 &&
      clean[0] === clean[clean.length - 2] &&
      clean[1] === clean[clean.length - 1]
    ) {
      clean.length -= 2;
    }
    let n = clean.length >> 1;
    if (n < 3) throw new Error('PolyCurve needs at least 3 distinct points');

    // Orientation and bounds.
    let a2 = 0;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xa = clean[2 * i];
      const ya = clean[2 * i + 1];
      a2 += xa * clean[2 * j + 1] - clean[2 * j] * ya;
      if (xa < x0) x0 = xa;
      if (xa > x1) x1 = xa;
      if (ya < y0) y0 = ya;
      if (ya > y1) y1 = ya;
    }
    const ccw = a2 >= 0;
    this.area = Math.abs(a2) / 2;
    this.bounds = { x0, y0, x1, y1 };

    // Start vertex: the one most nearly due +x of the origin.
    const ox = opts.origin ? opts.origin[0] : (x0 + x1) / 2;
    const oy = opts.origin ? opts.origin[1] : (y0 + y1) / 2;
    let start = 0;
    let bestDot = -Infinity;
    for (let i = 0; i < n; i++) {
      const dx = clean[2 * i] - ox;
      const dy = clean[2 * i + 1] - oy;
      const r = Math.hypot(dx, dy) || 1;
      const dot = dx / r;
      if (dot > bestDot) {
        bestDot = dot;
        start = i;
      }
    }

    const pts = new Float64Array(2 * n);
    for (let k = 0; k < n; k++) {
      const i = ccw ? (start + k) % n : mod(start - k, n);
      pts[2 * k] = clean[2 * i];
      pts[2 * k + 1] = clean[2 * i + 1];
    }
    this.pts = pts;
    this.n = n;

    const cum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      cum[i + 1] = cum[i] + Math.hypot(pts[2 * j] - pts[2 * i], pts[2 * j + 1] - pts[2 * i + 1]);
    }
    this.cum = cum;
    this.length = cum[n];

  }

  /**
   * The lookup grid behind nearest() and inside(): which segments pass
   * through each cell and each row. Built the first time either is asked.
   */
  private index(): void {
    const { pts, n } = this;
    const { x0, y0, x1, y1 } = this.bounds;
    // Uniform grid over the bounds.
    const w = x1 - x0;
    const h = y1 - y0;
    const side = Math.min(256, Math.max(4, Math.ceil(Math.sqrt(n))));
    const cs = Math.max(w, h) / side || 1;
    const nx = Math.max(1, Math.ceil(w / cs));
    const ny = Math.max(1, Math.ceil(h / cs));
    this.cs = cs;
    this.nx = nx;
    this.ny = ny;

    const ci = (x: number) => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cs)));
    const cj = (y: number) => Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / cs)));

    const cellCount = new Int32Array(nx * ny + 1);
    const rowCount = new Int32Array(ny + 1);
    const each = (fn: (seg: number, i0: number, i1: number, j0: number, j1: number) => void) => {
      for (let s = 0; s < n; s++) {
        const t = (s + 1) % n;
        const xa = pts[2 * s];
        const ya = pts[2 * s + 1];
        const xb = pts[2 * t];
        const yb = pts[2 * t + 1];
        fn(s, ci(Math.min(xa, xb)), ci(Math.max(xa, xb)), cj(Math.min(ya, yb)), cj(Math.max(ya, yb)));
      }
    };
    each((_s, i0, i1, j0, j1) => {
      for (let j = j0; j <= j1; j++) {
        rowCount[j + 1]++;
        for (let i = i0; i <= i1; i++) cellCount[j * nx + i + 1]++;
      }
    });
    for (let k = 0; k < nx * ny; k++) cellCount[k + 1] += cellCount[k];
    for (let k = 0; k < ny; k++) rowCount[k + 1] += rowCount[k];
    const cellSegs = new Int32Array(cellCount[nx * ny]);
    const rowSegs = new Int32Array(rowCount[ny]);
    const cellFill = cellCount.slice(0, nx * ny);
    const rowFill = rowCount.slice(0, ny);
    each((s, i0, i1, j0, j1) => {
      for (let j = j0; j <= j1; j++) {
        rowSegs[rowFill[j]++] = s;
        for (let i = i0; i <= i1; i++) cellSegs[cellFill[j * nx + i]++] = s;
      }
    });
    this.cellStart = cellCount;
    this.cellSegs = cellSegs;
    this.rowStart = rowCount;
    this.rowSegs = rowSegs;
    this.indexed = true;
  }

  point(u: number): [number, number] {
    const { cum, pts, n } = this;
    const s = mod(u, 1) * this.length;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    const j = (lo + 1) % n;
    const len = cum[lo + 1] - cum[lo];
    const t = len > 0 ? (s - cum[lo]) / len : 0;
    return [
      pts[2 * lo] + t * (pts[2 * j] - pts[2 * lo]),
      pts[2 * lo + 1] + t * (pts[2 * j + 1] - pts[2 * lo + 1]),
    ];
  }

  private segDist2(s: number, x: number, y: number): number {
    const pts = this.pts;
    const t = s + 1 === this.n ? 0 : s + 1;
    const xa = pts[2 * s];
    const ya = pts[2 * s + 1];
    const dx = pts[2 * t] - xa;
    const dy = pts[2 * t + 1] - ya;
    const l2 = dx * dx + dy * dy;
    let k = l2 > 0 ? ((x - xa) * dx + (y - ya) * dy) / l2 : 0;
    if (k < 0) k = 0;
    else if (k > 1) k = 1;
    this.bt = k;
    const ex = x - (xa + k * dx);
    const ey = y - (ya + k * dy);
    return ex * ex + ey * ey;
  }

  nearest(x: number, y: number, hit: Hit, maxDist = Infinity): void {
    if (!this.indexed) this.index();
    const b = this.bounds;
    const { cs, nx, ny, cellStart, cellSegs } = this;
    // q is p clamped into the grid; every grid point is at least as far from p as from q.
    const qx = x < b.x0 ? b.x0 : x > b.x1 ? b.x1 : x;
    const qy = y < b.y0 ? b.y0 : y > b.y1 ? b.y1 : y;
    let best = maxDist * maxDist;
    if ((x - qx) * (x - qx) + (y - qy) * (y - qy) > best) {
      hit.d = Infinity;
      return;
    }
    let cx = Math.floor((qx - b.x0) / cs);
    if (cx >= nx) cx = nx - 1;
    let cy = Math.floor((qy - b.y0) / cs);
    if (cy >= ny) cy = ny - 1;

    let bi = -1;
    let bt = 0;
    const scan = (i: number, j: number) => {
      const c = j * nx + i;
      for (let k = cellStart[c]; k < cellStart[c + 1]; k++) {
        const s = cellSegs[k];
        const d2 = this.segDist2(s, x, y);
        if (d2 < best) {
          best = d2;
          bi = s;
          bt = this.bt;
        }
      }
    };

    const rmax = Math.max(cx, nx - 1 - cx, cy, ny - 1 - cy);
    for (let r = 0; r <= rmax; r++) {
      if (r > 1) {
        const lb = (r - 1) * cs;
        if (lb * lb > best) break;
      }
      const jlo = cy - r;
      const jhi = cy + r;
      const ilo = cx - r;
      const ihi = cx + r;
      const ja = Math.max(jlo, 0);
      const jb = Math.min(jhi, ny - 1);
      for (let j = ja; j <= jb; j++) {
        if (j === jlo || j === jhi) {
          const ia = Math.max(ilo, 0);
          const ib = Math.min(ihi, nx - 1);
          for (let i = ia; i <= ib; i++) scan(i, j);
        } else {
          if (ilo >= 0) scan(ilo, j);
          if (ihi < nx) scan(ihi, j);
        }
      }
    }

    if (bi < 0) {
      hit.d = Infinity;
      return;
    }
    hit.d = Math.sqrt(best);
    // Position along the loop. Beyond an outward corner of the polyline a
    // whole wedge of points shares one nearest vertex; giving them all the
    // same u would make anything driven by u (thickness) step at every
    // vertex. So each vertex owns a short stretch of u, spread across its
    // wedge, and the segments either side give up that much.
    const { cum, pts, n } = this;
    const VERTEX_SHARE = 0.5;
    let s: number;
    if (bt > 0 && bt < 1) {
      const len = cum[bi + 1] - cum[bi];
      const q = Math.min(len / 4, VERTEX_SHARE);
      s = cum[bi] + q + bt * (len - 2 * q);
    } else {
      const v = bt === 0 ? bi : bi + 1 === n ? 0 : bi + 1;
      const pv = v === 0 ? n - 1 : v - 1;
      const nv = v + 1 === n ? 0 : v + 1;
      const vx = pts[2 * v];
      const vy = pts[2 * v + 1];
      const lp = cum[pv + 1] - cum[pv];
      const ln = cum[v + 1] - cum[v];
      const ex = x - vx;
      const ey = y - vy;
      // How far the point lies past the end of the previous segment, and before the start of the next.
      const past = Math.max(0, (ex * (vx - pts[2 * pv]) + ey * (vy - pts[2 * pv + 1])) / (lp || 1));
      const before = Math.max(0, -(ex * (pts[2 * nv] - vx) + ey * (pts[2 * nv + 1] - vy)) / (ln || 1));
      const phi = past + before > 0 ? past / (past + before) : 0.5;
      s = cum[v] + phi * Math.min(ln / 4, VERTEX_SHARE) - (1 - phi) * Math.min(lp / 4, VERTEX_SHARE);
    }
    let u = s / this.length;
    if (u < 0) u += 1;
    else if (u >= 1) u -= 1;
    hit.u = u;
  }

  inside(x: number, y: number): boolean {
    const b = this.bounds;
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return false;
    if (!this.indexed) this.index();
    const { pts, n, rowStart, rowSegs } = this;
    let row = Math.floor((y - b.y0) / this.cs);
    if (row >= this.ny) row = this.ny - 1;
    let c = false;
    for (let k = rowStart[row]; k < rowStart[row + 1]; k++) {
      const s = rowSegs[k];
      const t = s + 1 === n ? 0 : s + 1;
      const ya = pts[2 * s + 1];
      const yb = pts[2 * t + 1];
      if (ya > y !== yb > y) {
        const xa = pts[2 * s];
        const xc = xa + ((y - ya) / (yb - ya)) * (pts[2 * t] - xa);
        if (x < xc) c = !c;
      }
    }
    return c;
  }
}

export const circle = (r: number, cx = 0, cy = 0): Circle => new Circle(r, cx, cy);

export const polygon = (points: [number, number][], opts?: PolyOpts): PolyCurve =>
  new PolyCurve(points.flat(), opts);

/** Regular n-gon with circumradius r. rotation is the angle in degrees of the first vertex (90 = pointing up). */
export function regularPolygon(n: number, r: number, rotation = 90, cx = 0, cy = 0): PolyCurve {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (rotation / 360 + i / n) * TAU;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return polygon(pts, { origin: [cx, cy] });
}

/**
 * Add a semicircular bump to a loop. Travelling round the loop, the path
 * turns 90 degrees to the right (outward), sweeps a half circle to the left,
 * arrives back on its line and turns 90 degrees right to carry on.
 *
 * - at: where the middle of the bump sits, in degrees of the loop. A list
 *   gives several bumps, all placed on the original loop.
 * - radius: radius of the half circle, in world units.
 */
export function bump(
  curve: Curve,
  opts: { at: number | number[]; radius: number; origin?: [number, number] },
): PolyCurve {
  const L = curve.length;
  const mids = (Array.isArray(opts.at) ? opts.at : [opts.at]).map((a) => mod(a / 360, 1)).sort((a, b) => a - b);
  // The feet of each bump are found by walking along the loop, then the half
  // circle is built on the straight line between them.
  const feet = mids.map((mid) => {
    let reach = opts.radius / L;
    let A = curve.point(mid - reach);
    let B = curve.point(mid + reach);
    for (let it = 0; it < 8; it++) {
      const chord = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      reach *= (2 * opts.radius) / chord;
      A = curve.point(mid - reach);
      B = curve.point(mid + reach);
    }
    return { mid, reach, A, B };
  });

  const pts: number[] = [];
  feet.forEach(({ mid, reach, A, B }, k) => {
    const R = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2;
    const dx = (B[0] - A[0]) / (2 * R);
    const dy = (B[1] - A[1]) / (2 * R);
    const mx = (A[0] + B[0]) / 2;
    const my = (A[1] + B[1]) / 2;
    // The half circle, from A round the outside to B. Right of travel is (dy, -dx).
    const arcN = Math.max(16, Math.ceil((Math.PI * R) / 1.5));
    for (let j = 0; j <= arcN; j++) {
      const th = (j / arcN) * Math.PI;
      const c = -Math.cos(th) * R;
      const sn = Math.sin(th) * R;
      pts.push(mx + c * dx + sn * dy, my + c * dy - sn * dx);
    }
    // The loop from this bump's far foot on to the next bump's near foot.
    const last = k + 1 === feet.length;
    const nextFoot = feet[last ? 0 : k + 1];
    const start = mid + reach;
    const span = nextFoot.mid - nextFoot.reach + (last ? 1 : 0) - start;
    if (!(span > 0)) throw new Error('bump: bumps overlap');
    const n = Math.max(8, Math.ceil((span * L) / 1.5));
    for (let j = 1; j < n; j++) {
      const p = curve.point(start + (span * j) / n);
      pts.push(p[0], p[1]);
    }
  });
  return new PolyCurve(pts, { origin: opts.origin });
}
