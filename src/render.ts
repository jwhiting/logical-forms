// Renderers. These are consumers of forms and know nothing about how a form
// was built: PNG samples the field per pixel, SVG exports traced polygons.

import { crc32, deflateSync } from 'node:zlib';
import type { Bounds } from './curve.ts';
import type { Form } from './form.ts';
import { contours } from './contour.ts';

export interface Layer {
  form: Form;
  /** #rrggbb */
  color: string;
  opacity?: number;
}

export interface RenderOpts {
  /** World-space window to render. */
  view: Bounds;
  background?: string;
}

const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};

/** Rasterise by sampling each form's field at pixel centres; edges are anti-aliased from the field value. */
export function renderPNG(layers: Layer[], opts: RenderOpts & { width: number }): Buffer {
  const { view, width: W } = opts;
  const px = (view.x1 - view.x0) / W;
  const H = Math.round((view.y1 - view.y0) / px);
  const bg = rgb(opts.background ?? '#ffffff');
  const buf = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) buf.set(bg, i * 3);

  const TILE = 8;
  // Same margin as contour tracing: fields may change a little faster than distance.
  const reach = TILE * px * Math.SQRT1_2 * Number(process.env.SKIP_MARGIN ?? 3) + px;
  for (const layer of layers) {
    const [r, g, b] = rgb(layer.color);
    const op = layer.opacity ?? 1;
    const bb = layer.form.bounds;
    const i0 = Math.max(0, Math.floor((bb.x0 - view.x0) / px) - 1);
    const i1 = Math.min(W - 1, Math.ceil((bb.x1 - view.x0) / px) + 1);
    const j0 = Math.max(0, Math.floor((view.y1 - bb.y1) / px) - 1);
    const j1 = Math.min(H - 1, Math.ceil((view.y1 - bb.y0) / px) + 1);
    // Pixels are taken a tile at a time. One sample at the tile's centre
    // settles most tiles: if the form's edge is further away than the tile
    // reaches, the tile is wholly outside (skipped) or wholly inside
    // (painted solid) and its pixels need no samples of their own.
    for (let tj = j0; tj <= j1; tj += TILE) {
      for (let ti = i0; ti <= i1; ti += TILE) {
        const ie = Math.min(i1, ti + TILE - 1);
        const je = Math.min(j1, tj + TILE - 1);
        const centre = layer.form.f(view.x0 + (ti + TILE / 2) * px, view.y1 - (tj + TILE / 2) * px);
        const far = layer.form.steep ? Infinity : reach;
        if (centre > far) continue;
        const solid = centre < -far;
        for (let j = tj; j <= je; j++) {
          const y = view.y1 - (j + 0.5) * px;
          for (let i = ti; i <= ie; i++) {
            let c = solid ? 1 : 0.5 - layer.form.f(view.x0 + (i + 0.5) * px, y) / px;
            if (c <= 0) continue;
            if (c > 1) c = 1;
            c *= op;
            const o = (j * W + i) * 3;
            buf[o] += (r - buf[o]) * c;
            buf[o + 1] += (g - buf[o + 1]) * c;
            buf[o + 2] += (b - buf[o + 2]) * c;
          }
        }
      }
    }
  }

  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let j = 0; j < H; j++) {
    const row = j * (1 + W * 3);
    for (let k = 0; k < W * 3; k++) raw[row + 1 + k] = Math.round(buf[j * W * 3 + k]);
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Export each form's contour as polygon paths. `cell` controls how finely contours are traced. */
export function renderSVG(layers: Layer[], opts: RenderOpts & { cell?: number }): string {
  const { view } = opts;
  const w = view.x1 - view.x0;
  const h = view.y1 - view.y0;
  const n = (x: number) => x.toFixed(2);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}">`,
  ];
  if (opts.background) out.push(`<rect width="100%" height="100%" fill="${opts.background}"/>`);
  for (const layer of layers) {
    const loops = contours(layer.form, { cell: opts.cell });
    if (loops.length === 0) continue;
    let d = '';
    for (const loop of loops) {
      const p = loop.pts;
      for (let i = 0; i < loop.n; i++) {
        d += `${i === 0 ? 'M' : 'L'}${n(p[2 * i] - view.x0)} ${n(view.y1 - p[2 * i + 1])}`;
      }
      d += 'Z';
    }
    const op = layer.opacity === undefined ? '' : ` fill-opacity="${layer.opacity}"`;
    out.push(`<path fill="${layer.color}"${op} fill-rule="evenodd" d="${d}"/>`);
  }
  out.push('</svg>');
  return out.join('\n');
}
