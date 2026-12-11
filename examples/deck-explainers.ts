// Small single-idea pictures for the slide deck (deck/index.html): one rule
// per picture, building from a disc to nested rings. Written to deck/assets/.

import { writeFileSync } from 'node:fs';
import type { Form, Layer } from '../src/index.ts';
import {
  circle, bump, regularPolygon, fill, stroke, wave, rhythm, frequency, offset, union, outline, renderPNG,
} from '../src/index.ts';

const ink = '#1d1f27';
const red = '#d1495b';
const paper = '#f4f1ea';
const ring = circle(85);

function save(name: string, layers: Layer[], half = 150, width = 560, background = paper) {
  const view = { x0: -half, y0: -half, x1: half, y1: half };
  writeFileSync(new URL(`../deck/assets/${name}.png`, import.meta.url), renderPNG(layers, { view, width, background }));
  console.log(name);
}
const one = (form: Form, color = ink): Layer[] => [{ form, color }];
const largest = (curves: ReturnType<typeof outline>) => curves.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a));
const around = (form: Form, expand = 14) =>
  union(...outline(form, { expand, cell: 0.5, outer: false }).map((c) => stroke(c, { width: 5 })));

// 1. A path with thickness
save('disc', one(fill(circle(100))));
save('donut', one(stroke(ring, { width: 30 })));

// 2. Interrupt it
save('gap-half', one(stroke(ring, { width: 30, dashes: { count: 1, gap: 180 } })));
save('gap-three', one(stroke(ring, { width: 30, dashes: { count: 3, gap: 30 } })));
save('gap-round', one(stroke(ring, { width: 30, dashes: { count: 3, gap: 30 }, cap: 'round' })));

// 3. Vary the thickness; give the gaps a rhythm
save('thick-wave', one(stroke(ring, { width: wave({ base: 26, amp: 16, cycles: 6 }) })));
const beat = rhythm({ cycles: 2, steps: 7, ratio: 9, gap: 4 });
save('rhythm', one(stroke(ring, { width: 22, dashes: { pattern: beat } })));
const busy = frequency(beat);
save('rhythm-thick', one(stroke(ring, { width: (u) => 12 + 30 * busy(u), dashes: { pattern: beat }, variance: 'outward' })));

// 4. An outline, pushed outward, is a new shape
const roundedTri = outline(fill(regularPolygon(3, 70)), { expand: 28, cell: 0.5 })[0];
const hollowTri = stroke(roundedTri, { width: 18 });
save('outline-0', one(hollowTri));
save('outline-1', [...one(hollowTri), ...one(around(hollowTri), red)]);
// A gapped ring, twice: once where the gaps shape the outline, once where they are only drawn
// and the outline follows the ring as if it were whole. The pieces use the second.
const gapped = (affectsContour: boolean) => stroke(roundedTri, { width: 18, dashes: { count: 3, gap: 44, phase: 22, affectsContour }, cap: 'round' });
save('outline-gap', [...one(gapped(true)), ...one(around(gapped(true)), red)]);
save('outline-whole', [...one(gapped(false)), ...one(around(gapped(false)), red)]);

// 5. Repeat: each ring follows the outline of the one inside it, with its own rule
const palette = ['#1d1f27', '#d1495b', '#e09f3e', '#2a6f97', '#6a4c93', '#3a7d44'];
function nest(count: number): Layer[] {
  const layers: Layer[] = [];
  // As in the pieces, gaps are only drawn: each outline follows its ring as if it were whole.
  // What does carry outward is thickness: every third ring swells and thins, and later rings follow.
  const deg = (path: { length: number }, units: number) => (360 * units) / path.length;
  let form: Form = stroke(roundedTri, { width: 14, dashes: { count: 3, gap: deg(roundedTri, 13), phase: 60, affectsContour: false } });
  layers.push({ form, color: palette[0] });
  for (let k = 1; k < count; k++) {
    const path = largest(outline(form, { expand: 9, cell: 0.6 }));
    const rules = [
      { width: 7, dashes: { count: 5 + k, gap: deg(path, 12), phase: k * 23, affectsContour: false } },
      { width: wave({ base: 8, amp: 4, cycles: 5 }), variance: 'outward' as const },
      { width: 9, dashes: { pattern: rhythm({ cycles: 2, steps: 5, ratio: 6, gap: deg(path, 10), phase: k * 31 }), affectsContour: false } },
    ];
    form = stroke(path, rules[(k - 1) % rules.length]);
    layers.push({ form, color: palette[k % palette.length] });
  }
  return layers;
}
for (const n of [1, 2, 4, 14]) save(`nest-${n}`, nest(n), 300, 560);

// 6. What "a shape is a description" means: every point can be asked how far
// it is from the shape. Bands of equal distance, outside (warm) and inside.
const shape = stroke(ring, { width: 34, dashes: { count: 3, gap: 34 }, cap: 'round' });
const field: Layer[] = [];
const warm = ['#fbe9c9', '#f6d39a', '#f0b96a', '#e99a48'];
// Each band is the shape's outline pushed out by a further 11, traced the way every ring in the project is.
for (let k = warm.length; k >= 1; k--) {
  field.push({ form: fill(outline(shape, { expand: k * 11, cell: 0.5, outer: false })), color: warm[warm.length - k] });
}
field.push({ form: shape, color: ink });
save('field', field, 170, 640, '#fdf6e8');

// 7. The bump: the path leaves its line, draws a semicircle, and returns.
// Every later ring follows the outline of the one inside, so it inherits the bump.
const plain = circle(70);
const bumped = bump(plain, { at: 90, radius: 24 });
save('bump-0', one(stroke(plain, { width: 7 })), 190);
save('bump-1', one(stroke(bumped, { width: 7 })), 190);
{
  const layers: Layer[] = [];
  let form: Form = stroke(bumped, { width: 7 });
  layers.push({ form, color: ink });
  for (let k = 1; k < 7; k++) {
    // Creases are healed, a little more with each ring, as in the pieces.
    form = stroke(largest(outline(form, { expand: 9, cell: 0.5, heal: 6 + 5 * k })), { width: 5 });
    layers.push({ form, color: k % 2 ? red : ink });
  }
  save('bump-2', layers, 190);
}
