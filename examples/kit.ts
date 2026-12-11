// The kit of layer styles shared by the layered compositions
// (examples/study-set.ts) and the colonies (examples/colonies.ts). A style
// takes a path and a spec and returns what is drawn and what the next
// contour follows.

import type { Curve, Form, Pattern } from '../src/index.ts';
import { bump, stroke, rhythm, frequency, outline } from '../src/index.ts';

/** Contour tracing resolution, in world units. Larger is faster and coarser. */
export const settings = { cell: 0.75 };
export const origin: [number, number] = [0, 0];
const TAU = Math.PI * 2;

export type Spec = { gap?: number } & (
  | { kind: 'flower'; at: number[]; radius: number; width?: number }
  | { kind: 'keystone'; cycles: number; steps: number; ratio: number; base?: number; amp: number; power?: number; phase?: number }
  | { kind: 'necklace'; cycles: number; steps: number; ratio: number; min: number; max: number; phase?: number }
  | { kind: 'sunburst'; cycles: number; base: number; amp: number; power?: number; phase?: number; pitch?: number }
  | { kind: 'pinwheel'; rings: number; count: number; turn: number; width?: number; spacing?: number; phase?: number }
  | { kind: 'line'; width?: number }
);

export const wrap = (a: number, n: number) => ((a % n) + n) % n;
const centreOf = (seg: [number, number]) => seg[0] + seg[1] / 2;
const pick = (p: Pattern, shortest: boolean) => p.reduce((a, b) => ((shortest ? b[1] < a[1] : b[1] > a[1]) ? b : a));

/**
 * A rhythm with as many steps as fit while its shortest segment is at least
 * `least` world units long, turned so that its shortest (or longest) segment
 * is centred at `phase` degrees round the loop.
 */
export function fitted(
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
export const reachOf = (s: Spec): number =>
  s.kind === 'keystone' ? (s.base ?? 6) + s.amp : s.kind === 'sunburst' ? s.base + s.amp : s.kind === 'necklace' ? s.max : 10;

export const largest = (curves: { area: number }[]) => curves.reduce((a, b) => (b.area > a.area ? b : a));

/** One layer on a path: what is drawn (one form per colour), and what the next contour follows. */
export function make(spec: Spec, path: Curve): { drawn: Form | Form[]; next: Form } {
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
          ringPath = largest(outline(whole, { expand: spec.spacing ?? 7, cell: settings.cell, origin, heal: 18 })) as unknown as Curve;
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

