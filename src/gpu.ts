// A GPU evaluator for forms, for the browser (WebGL2).
//
// A form's field f is the definition of the form; almost all the time spent
// evaluating fields goes on one question, "which piece of this path is
// nearest to this point?", asked at every point of a grid. Here that question
// is answered for a whole grid at once: every segment of the path stamps its
// own id onto the grid cells it passes through, and the ids then spread
// outward in a few passes (jump flooding), each cell keeping whichever
// segment it has heard of that is nearest. The rest of each field (thickness,
// gaps, caps, combining) is then one cheap pass per form.
//
// The evaluator reads a form's `node` description, never its f. Results agree
// with f to within the precision of 32-bit floats and the resolution of the
// thickness and gap tables, not exactly.

import type { Curve } from './curve.ts';
import { Circle, PolyCurve } from './curve.ts';
import type { Form } from './form.ts';
import type { Sampled } from './contour.ts';

export interface Grid {
  /** World position of sample (0, 0). */
  x0: number;
  y0: number;
  cell: number;
  nx: number;
  ny: number;
}

const ATLAS = 2048; // working textures are this square; a grid uses the lower-left corner
const DATAW = 1024; // data textures are this wide
const TABLE = 4096; // samples in a thickness or gap table

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define DATAW ${DATAW}
#define TABLE ${TABLE}
uniform vec2 uOrigin; uniform float uCell;
vec2 wp() { return uOrigin + (gl_FragCoord.xy - 0.5) * uCell; }
float segd(vec2 p, vec2 a, vec2 b) {
  vec2 e = b - a; float l2 = dot(e, e);
  float k = l2 > 0.0 ? clamp(dot(p - a, e) / l2, 0.0, 1.0) : 0.0;
  return length(p - (a + k * e));
}
vec4 datum(sampler2D t, int i) { return texelFetch(t, ivec2(i % DATAW, i / DATAW), 0); }
`;

const FULL_VS = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0, 0.0, 1.0); }`;

// Each segment stamps its id on the cells within uE of it; the depth test keeps the nearest.
const SEED_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define DATAW ${DATAW}
uniform sampler2D uSeg; uniform vec2 uOrigin; uniform float uCell; uniform vec2 uSize; uniform float uE;
flat out float vId; flat out vec4 vSeg;
void main() {
  int id = gl_InstanceID;
  vec4 s = texelFetch(uSeg, ivec2(id % DATAW, id / DATAW), 0);
  vec2 e = s.zw - s.xy; float l = length(e);
  vec2 dir = l > 0.0 ? e / l : vec2(1.0, 0.0); vec2 nrm = vec2(-dir.y, dir.x);
  float sx = (gl_VertexID & 1) == 0 ? -1.0 : 1.0; float sy = (gl_VertexID & 2) == 0 ? -1.0 : 1.0;
  vec2 pos = (sx < 0.0 ? s.xy - dir * uE : s.zw + dir * uE) + nrm * sy * uE;
  vec2 pix = (pos - uOrigin) / uCell + 0.5;
  gl_Position = vec4(pix / uSize * 2.0 - 1.0, 0.0, 1.0);
  vId = float(id); vSeg = s;
}`;
const SEED_FS = `${HEAD}
uniform float uE; flat in float vId; flat in vec4 vSeg; out float o;
void main() { float d = segd(wp(), vSeg.xy, vSeg.zw); gl_FragDepth = clamp(d / (3.0 * uE), 0.0, 0.999); o = vId; }`;

const FLOOD_FS = `${HEAD}
uniform sampler2D uId; uniform sampler2D uSeg; uniform int uStep; uniform ivec4 uBox; out float o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); vec2 p = wp(); float best = -1.0; float bd = 1e30;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = c + ivec2(i, j) * uStep;
    if (q.x < uBox.x || q.y < uBox.y || q.x >= uBox.z || q.y >= uBox.w) continue;
    float id = texelFetch(uId, q, 0).r;
    if (id < 0.0) continue;
    vec4 s = datum(uSeg, int(id));
    float d = segd(p, s.xy, s.zw);
    if (d < bd) { bd = d; best = id; }
  }
  o = best;
}`;

// Inside or outside: every segment draws a triangle to a fixed pivot; a point covered an odd number of times is inside.
const PARITY_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define DATAW ${DATAW}
uniform sampler2D uSeg; uniform vec2 uOrigin; uniform float uCell; uniform vec2 uSize; uniform vec2 uPivot;
void main() {
  vec4 s = texelFetch(uSeg, ivec2(gl_InstanceID % DATAW, gl_InstanceID / DATAW), 0);
  vec2 pos = gl_VertexID == 0 ? uPivot : gl_VertexID == 1 ? s.xy : s.zw;
  vec2 pix = (pos - uOrigin) / uCell + 0.5;
  gl_Position = vec4(pix / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const ONE_FS = `#version 300 es
precision highp float; out float o; void main() { o = 1.0; }`;

const FILL_FS = `${HEAD}
uniform sampler2D uId; uniform sampler2D uSeg; uniform sampler2D uPar; uniform float uBand; out float o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float id = texelFetch(uId, c, 0).r; float d = uBand;
  if (id >= 0.0) { vec4 s = datum(uSeg, int(id)); d = min(uBand, segd(wp(), s.xy, s.zw)); }
  bool inside = mod(texelFetch(uPar, c, 0).r, 2.0) > 0.5;
  o = inside ? -d : d;
}`;

const STROKE_FS = `${HEAD}
uniform sampler2D uId; uniform sampler2D uPts; uniform sampler2D uPar; uniform sampler2D uW; uniform sampler2D uA; uniform sampler2D uCaps;
uniform int uCount; uniform float uL; uniform float uInner; uniform float uFar; uniform float uMaxD; uniform float uFlat; uniform float uS0;
uniform int uOutward; uniform int uHasAlong; uniform int uHasCaps; out float o;
vec4 pt(int i) { i = ((i % uCount) + uCount) % uCount; return texelFetch(uPts, ivec2(i % DATAW, i / DATAW), 0); }
float table(sampler2D t, float u) {
  float f = fract(u) * float(TABLE); int i0 = int(floor(f)); float fr = f - float(i0);
  i0 = i0 % TABLE; int i1 = (i0 + 1) % TABLE;
  return mix(texelFetch(t, ivec2(i0, 0), 0).r, texelFetch(t, ivec2(i1, 0), 0).r, fr);
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float id = texelFetch(uId, c, 0).r;
  if (id < 0.0) { o = uFar; return; }
  int i = int(id); vec4 A = pt(i); vec4 B = pt(i + 1); vec2 a = A.xy; vec2 b = B.xy; vec2 p = wp();
  vec2 e = b - a; float l2 = dot(e, e);
  float bt = l2 > 0.0 ? clamp(dot(p - a, e) / l2, 0.0, 1.0) : 0.0;
  float d = length(p - (a + bt * e));
  if (d > uMaxD) { o = uFar; return; }
  // Position along the loop, as PolyCurve.nearest gives it: each vertex owns a short stretch of u spread across its wedge.
  float len = sqrt(l2); float s;
  if (bt > 0.0 && bt < 1.0) { float q = min(len / 4.0, 0.5); s = A.z + q + bt * (len - 2.0 * q); }
  else {
    vec2 v; vec2 pv; vec2 nv; float cv;
    if (bt == 0.0) { v = a; pv = pt(i - 1).xy; nv = b; cv = A.z; } else { v = b; pv = a; nv = pt(i + 2).xy; cv = A.z + len; }
    float lp = length(v - pv); float ln = length(nv - v); vec2 ex = p - v;
    float past = max(0.0, dot(ex, v - pv) / (lp > 0.0 ? lp : 1.0));
    float before = max(0.0, -dot(ex, nv - v) / (ln > 0.0 ? ln : 1.0));
    float phi = past + before > 0.0 ? past / (past + before) : 0.5;
    s = cv + phi * min(ln / 4.0, 0.5) - (1.0 - phi) * min(lp / 4.0, 0.5);
  }
  float u = fract(s / uL);
  float w = uFlat >= 0.0 ? uFlat : max(0.0, table(uW, u));
  float v;
  if (uOutward == 0) v = d - w / 2.0;
  else v = mod(texelFetch(uPar, c, 0).r, 2.0) > 0.5 ? d - uInner : d - (w - uInner);
  if (uHasAlong == 1) v = max(v, table(uA, u - uS0) * uL);
  if (uHasCaps == 1) v = min(v, texelFetch(uCaps, c, 0).r);
  o = v;
}`;

const CAPS_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define DATAW ${DATAW}
uniform sampler2D uData; uniform vec2 uOrigin; uniform float uCell; uniform vec2 uSize; uniform float uReach;
flat out vec3 vCap;
void main() {
  vec4 cpt = texelFetch(uData, ivec2(gl_InstanceID % DATAW, gl_InstanceID / DATAW), 0);
  float h = cpt.z + uReach;
  vec2 pos = cpt.xy + vec2((gl_VertexID & 1) == 0 ? -h : h, (gl_VertexID & 2) == 0 ? -h : h);
  vec2 pix = (pos - uOrigin) / uCell + 0.5;
  gl_Position = vec4(pix / uSize * 2.0 - 1.0, 0.0, 1.0);
  vCap = cpt.xyz;
}`;
const CAPS_FS = `${HEAD}
flat in vec3 vCap; out float o; void main() { o = length(wp() - vCap.xy) - vCap.z; }`;

const CIRCLE_FS = `${HEAD}
uniform vec3 uCircle; out float o; void main() { o = length(wp() - uCircle.xy) - uCircle.z; }`;

// op 0: min(a, b); 1: max(a, b); 2: a alone. Each input is scaled and biased first.
const COMBINE_FS = `${HEAD}
uniform sampler2D uTa; uniform sampler2D uTb; uniform vec4 uAff; uniform int uOp; out float o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float a = texelFetch(uTa, c, 0).r * uAff.x + uAff.y;
  if (uOp == 2) { o = a; return; }
  float b = texelFetch(uTb, c, 0).r * uAff.z + uAff.w;
  o = uOp == 0 ? min(a, b) : max(a, b);
}`;

const CLIP_FS = `${HEAD}
uniform sampler2D uBody; uniform sampler2D uOf; uniform float uInset; out float o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float edge = texelFetch(uBody, c, 0).r + uInset;
  o = edge > 3.0 ? edge : max(edge, texelFetch(uOf, c, 0).r);
}`;

// For reading back: two neighbouring samples per pixel, each as a signed 16-bit
// number of 1/4096ths of a cell above the level being traced. A quarter of the
// bytes of reading floats, and a format every driver reads back quickly.
const PACK_FS = `${HEAD}
uniform sampler2D uField; uniform float uLevel; uniform ivec2 uN; out vec4 o;
// The sample at a grid point, less the level; the grid's border always counts as outside.
float at(ivec2 p) {
  if (p.x <= 0 || p.y <= 0 || p.x >= uN.x - 1 || p.y >= uN.y - 1) return 1e9;
  return texelFetch(uField, p, 0).r - uLevel;
}
vec2 enc(float f) {
  float q = clamp(floor(f / uCell * 4096.0 + 0.5), -32767.0, 32767.0);
  if (f < 0.0) q = min(q, -1.0);
  if (q < 0.0) q += 65536.0;
  float hi = floor(q / 256.0);
  return vec2(q - hi * 256.0, hi) / 255.0;
}
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (c.y < uN.y) { o = vec4(enc(at(ivec2(2 * c.x, c.y))), enc(at(ivec2(2 * c.x + 1, c.y)))); return; }
  // Above the samples: one flag per tile of 16 by 8 cells, set where the level passes through it.
  ivec2 t = ivec2(c.x * 16, (c.y - uN.y) * 8);
  bool first = at(t) < 0.0; bool crosses = false;
  for (int j = 0; j <= 8; j++) for (int i = 0; i <= 16; i++) if ((at(t + ivec2(i, j)) < 0.0) != first) crosses = true;
  o = vec4(crosses ? 1.0 : 0.0);
}`;

const PAINT_FS = `${HEAD}
uniform sampler2D uField; uniform vec4 uColor; out vec4 o;
void main() {
  float f = texelFetch(uField, ivec2(gl_FragCoord.xy), 0).r;
  o = vec4(uColor.rgb, clamp(0.5 - f / uCell, 0.0, 1.0) * uColor.a);
}`;

interface Data {
  tex: WebGLTexture;
  count: number;
}

export interface Gpu {
  /** The form's field at every point of a grid, accurate wherever its magnitude is within `need`. */
  sample(form: Form, grid: Grid, need: number): Float32Array;
  /** The same less `level`, as 16-bit numbers in units of 1/4096 of a cell, for contour tracing. The grid must have an even number of columns. */
  samplePacked(form: Form, grid: Grid, need: number, level: number): Sampled;
  /** Draw layers onto the canvas, as renderPNG does. */
  render(layers: { form: Form; color: string; opacity?: number }[], opts: { view: { x0: number; y0: number; x1: number; y1: number }; width: number; background?: string }): void;
  /** Free everything cached for the forms seen so far. Call between frames. */
  reset(): void;
  stats: { passes: number; samples: number; readMs: number };
}

export function createGpu(canvas: HTMLCanvasElement | OffscreenCanvas): Gpu {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false }) as WebGL2RenderingContext | null;
  if (!gl) throw new Error('WebGL2 is not available');
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float render targets are not available');
  if (!gl.getExtension('EXT_float_blend')) throw new Error('float blending is not available');
  const stats = { passes: 0, samples: 0, readMs: 0 };

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`${gl.getShaderInfoLog(sh)}\n${src}`);
    return sh;
  };
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link failed');
    const locs = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (name: string) => (locs.has(name) ? locs.get(name)! : (locs.set(name, gl.getUniformLocation(p, name)), locs.get(name)!)) };
  };
  type Prog = ReturnType<typeof program>;
  const P = {
    seed: program(SEED_VS, SEED_FS),
    flood: program(FULL_VS, FLOOD_FS),
    parity: program(PARITY_VS, ONE_FS),
    fill: program(FULL_VS, FILL_FS),
    stroke: program(FULL_VS, STROKE_FS),
    caps: program(CAPS_VS, CAPS_FS),
    circle: program(FULL_VS, CIRCLE_FS),
    combine: program(FULL_VS, COMBINE_FS),
    clip: program(FULL_VS, CLIP_FS),
    paint: program(FULL_VS, PAINT_FS),
    pack: program(FULL_VS, PACK_FS),
  };

  const texture = (w: number, h: number, internal: number, format: number, data: Float32Array | null) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE15); // a unit no pass uses, so creating a texture never disturbs one that is bound
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  // Working textures, all the same size, handed out and taken back.
  const free: WebGLTexture[] = [];
  const take = () => free.pop() ?? texture(ATLAS, ATLAS, gl.R32F, gl.RED, null);
  const give = (t: WebGLTexture) => free.push(t);

  const fbo = gl.createFramebuffer()!;
  const depth = gl.createRenderbuffer()!;
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, ATLAS, ATLAS);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);

  const packed = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(gl.TEXTURE_2D, packed);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ATLAS, ATLAS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  let g: Grid = { x0: 0, y0: 0, cell: 1, nx: 1, ny: 1 };
  /** The part of the grid passes draw to: i0, j0, i1, j1. Narrowed to a form's surroundings while it is evaluated. */
  let box: [number, number, number, number] = [0, 0, 1, 1];
  const whole = () => (box = [0, 0, g.nx, g.ny]);
  /** Narrow the box to world bounds grown by `grow`. False if nothing of the grid is left. */
  const narrow = (b: { x0: number; y0: number; x1: number; y1: number }, grow: number): boolean => {
    const i0 = Math.max(0, Math.floor((b.x0 - grow - g.x0) / g.cell));
    const j0 = Math.max(0, Math.floor((b.y0 - grow - g.y0) / g.cell));
    const i1 = Math.min(g.nx, Math.ceil((b.x1 + grow - g.x0) / g.cell) + 1);
    const j1 = Math.min(g.ny, Math.ceil((b.y1 + grow - g.y0) / g.cell) + 1);
    box = [i0, j0, i1, j1];
    return i1 > i0 && j1 > j0;
  };
  /** A working texture holding one value over the whole grid. */
  const constant = (value: number): WebGLTexture => {
    const t = take();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.scissor(0, 0, g.nx, g.ny);
    gl.clearColor(value, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  };
  /** Start a pass: where it draws, and the uniforms every pass shares. */
  const pass = (prog: Prog, target: WebGLTexture | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? fbo : null);
    if (target) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    gl.viewport(0, 0, g.nx, g.ny);
    gl.scissor(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    gl.useProgram(prog.p);
    gl.uniform2f(prog.u('uOrigin'), g.x0, g.y0);
    gl.uniform1f(prog.u('uCell'), g.cell);
    gl.uniform2f(prog.u('uSize'), g.nx, g.ny);
    stats.passes++;
  };
  const bind = (prog: Prog, name: string, unit: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(prog.u(name), unit);
  };
  const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.SCISSOR_TEST);
  gl.bindVertexArray(gl.createVertexArray());

  // Data kept for the forms seen since the last reset.
  const owned: WebGLTexture[] = [];
  const dataTex = (values: Float32Array, count: number): Data => {
    const h = Math.max(1, Math.ceil(count / DATAW));
    const padded = new Float32Array(DATAW * h * 4);
    padded.set(values);
    const tex = texture(DATAW, h, gl.RGBA32F, gl.RGBA, padded);
    owned.push(tex);
    return { tex, count };
  };
  const polys = new Map<Curve, Float64Array>();
  const pointsOf = (curve: Curve): Float64Array => {
    let pts = polys.get(curve);
    if (pts) return pts;
    if (curve instanceof PolyCurve) pts = curve.pts;
    else if (curve instanceof Circle) {
      // A circle becomes a many-sided polygon here, starting at u = 0.
      const n = Math.max(360, Math.min(4096, Math.ceil(curve.length / 0.5)));
      pts = new Float64Array(2 * n);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        pts[2 * k] = curve.cx + curve.r * Math.cos(a);
        pts[2 * k + 1] = curve.cy + curve.r * Math.sin(a);
      }
    } else throw new Error('gpu: unknown kind of curve');
    polys.set(curve, pts);
    return pts;
  };
  /** Segments of one or more loops as ax, ay, bx, by. */
  const segCache = new Map<Curve, Data>();
  const segsOf = (curves: Curve[]): Data => {
    if (curves.length === 1 && segCache.has(curves[0])) return segCache.get(curves[0])!;
    const all = curves.map(pointsOf);
    const total = all.reduce((sum, p) => sum + p.length / 2, 0);
    const v = new Float32Array(total * 4);
    let o = 0;
    for (const pts of all) {
      const n = pts.length / 2;
      for (let i = 0; i < n; i++) {
        const j = i + 1 === n ? 0 : i + 1;
        v[o++] = pts[2 * i];
        v[o++] = pts[2 * i + 1];
        v[o++] = pts[2 * j];
        v[o++] = pts[2 * j + 1];
      }
    }
    const data = dataTex(v, total);
    if (curves.length === 1) segCache.set(curves[0], data);
    return data;
  };
  /** Points of one loop as x, y, distance along the loop so far. */
  const ptsCache = new Map<Curve, Data & { length: number }>();
  const ptsOf = (curve: Curve) => {
    let d = ptsCache.get(curve);
    if (d) return d;
    const pts = pointsOf(curve);
    const n = pts.length / 2;
    const v = new Float32Array(n * 4);
    let cum = 0;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      v[4 * i] = pts[2 * i];
      v[4 * i + 1] = pts[2 * i + 1];
      v[4 * i + 2] = cum;
      cum += Math.hypot(pts[2 * j] - pts[2 * i], pts[2 * j + 1] - pts[2 * i + 1]);
    }
    d = { ...dataTex(v, n), length: cum };
    ptsCache.set(curve, d);
    return d;
  };
  const tables = new Map<unknown, WebGLTexture>();
  const tableOf = (key: unknown, fn: (u: number) => number): WebGLTexture => {
    let t = tables.get(key);
    if (t) return t;
    const v = new Float32Array(TABLE);
    for (let k = 0; k < TABLE; k++) v[k] = fn(k / TABLE);
    t = texture(TABLE, 1, gl.R32F, gl.RED, v);
    owned.push(t);
    tables.set(key, t);
    return t;
  };

  /** For every grid point, the id of the nearest segment, found out to `reach` world units. */
  const nearestIds = (segs: Data, reach: number): WebGLTexture => {
    let a = take();
    const E = g.cell;
    pass(P.seed, a);
    gl.uniform1f(P.seed.u('uE'), E);
    bind(P.seed, 'uSeg', 0, segs.tex);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearColor(-1, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, segs.count);
    gl.disable(gl.DEPTH_TEST);

    // Steps s, s/2, ... 1 carry an id up to 2s - 1 cells; then one more step of 1 tidies up.
    const cells = Math.min(Math.max(box[2] - box[0], box[3] - box[1]), Math.ceil(reach / g.cell) + 1);
    let step = 1;
    while (2 * step - 1 < cells) step *= 2;
    const steps: number[] = [];
    for (; step >= 1; step >>= 1) steps.push(step);
    steps.push(1);
    let b = take();
    for (const s of steps) {
      pass(P.flood, b);
      bind(P.flood, 'uId', 0, a);
      bind(P.flood, 'uSeg', 1, segs.tex);
      gl.uniform1i(P.flood.u('uStep'), s);
      gl.uniform4i(P.flood.u('uBox'), box[0], box[1], box[2], box[3]);
      full();
      [a, b] = [b, a];
    }
    give(b);
    return a;
  };

  /** For every grid point, how many times it is covered by the loops' fans: odd means inside. */
  const parity = (segs: Data, pivot: [number, number]): WebGLTexture => {
    const t = take();
    pass(P.parity, t);
    bind(P.parity, 'uSeg', 0, segs.tex);
    gl.uniform2f(P.parity.u('uPivot'), pivot[0], pivot[1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, segs.count);
    gl.disable(gl.BLEND);
    return t;
  };

  /** The field of a form over the current grid, as a texture the caller must give back. */
  const evaluate = (form: Form, need: number): WebGLTexture => {
    const node = form.node;
    if (!node) throw new Error('gpu: this form has no description to evaluate');
    switch (node.op) {
      case 'translate': {
        const saved = g;
        g = { ...g, x0: g.x0 - node.dx, y0: g.y0 - node.dy };
        const t = evaluate(node.of, need);
        g = saved;
        return t;
      }
      case 'circle': {
        const t = take();
        pass(P.circle, t);
        gl.uniform3f(P.circle.u('uCircle'), node.cx, node.cy, node.r);
        full();
        return t;
      }
      case 'affine': {
        const a = evaluate(node.of, need / Math.abs(node.scale) + Math.abs(node.bias));
        const t = take();
        pass(P.combine, t);
        bind(P.combine, 'uTa', 0, a);
        gl.uniform4f(P.combine.u('uAff'), node.scale, node.bias, 1, 0);
        gl.uniform1i(P.combine.u('uOp'), 2);
        full();
        give(a);
        return t;
      }
      case 'min':
      case 'max': {
        let acc = evaluate(node.of[0], need);
        for (let k = 1; k < node.of.length; k++) {
          const b = evaluate(node.of[k], need);
          const t = take();
          pass(P.combine, t);
          bind(P.combine, 'uTa', 0, acc);
          bind(P.combine, 'uTb', 1, b);
          gl.uniform4f(P.combine.u('uAff'), 1, 0, 1, 0);
          gl.uniform1i(P.combine.u('uOp'), node.op === 'min' ? 0 : 1);
          full();
          give(acc);
          give(b);
          acc = t;
        }
        return acc;
      }
      case 'clip': {
        const body = evaluate(node.body, need + Math.abs(node.inset) + 4);
        const of = evaluate(node.of, need);
        const t = take();
        pass(P.clip, t);
        bind(P.clip, 'uBody', 0, body);
        bind(P.clip, 'uOf', 1, of);
        gl.uniform1f(P.clip.u('uInset'), node.inset);
        full();
        give(body);
        give(of);
        return t;
      }
      case 'fill': {
        const reach = Math.min(node.band, need + 2 * g.cell);
        // Beyond the loops' surroundings the field is just "outside, and far".
        const t = constant(reach);
        if (!narrow(form.bounds, reach + g.cell)) return whole(), t;
        const segs = segsOf(node.curves);
        const ids = nearestIds(segs, reach);
        const first = pointsOf(node.curves[0]);
        const par = parity(segs, [first[0], first[1]]);
        pass(P.fill, t);
        bind(P.fill, 'uId', 0, ids);
        bind(P.fill, 'uSeg', 1, segs.tex);
        bind(P.fill, 'uPar', 2, par);
        gl.uniform1f(P.fill.u('uBand'), reach);
        full();
        give(ids);
        give(par);
        whole();
        return t;
      }
      case 'stroke': {
        const limited = node.half + need + 2 * g.cell < node.maxD;
        const reach = limited ? node.half + need + 2 * g.cell : node.maxD;
        const far = limited ? need + 2 * g.cell : node.band;
        const t = constant(far);
        if (!narrow(node.curve.bounds, reach + g.cell)) return whole(), t;
        const segs = segsOf([node.curve]);
        const pts = ptsOf(node.curve);
        const ids = nearestIds(segs, reach);
        const first = pointsOf(node.curve);
        const par = node.outward ? parity(segs, [first[0], first[1]]) : null;
        let caps: WebGLTexture | null = null;
        if (node.caps) {
          const count = node.caps.length / 3;
          const v = new Float32Array(count * 4);
          for (let k = 0; k < count; k++) v.set([node.caps[3 * k], node.caps[3 * k + 1], node.caps[3 * k + 2]], 4 * k);
          const data = dataTex(v, count);
          caps = take();
          pass(P.caps, caps);
          bind(P.caps, 'uData', 0, data.tex);
          gl.uniform1f(P.caps.u('uReach'), Math.min(node.maxD, need + 2 * g.cell));
          gl.clearColor(1e30, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendEquation(gl.MIN);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
          gl.disable(gl.BLEND);
          gl.blendEquation(gl.FUNC_ADD);
        }
        const S = P.stroke;
        pass(S, t);
        bind(S, 'uId', 0, ids);
        bind(S, 'uPts', 1, pts.tex);
        bind(S, 'uPar', 2, par ?? ids);
        bind(S, 'uW', 3, node.flat === null ? tableOf(node.W, node.W) : ids);
        bind(S, 'uA', 4, node.along ? tableOf(node.along, node.along) : ids);
        bind(S, 'uCaps', 5, caps ?? ids);
        gl.uniform1i(S.u('uCount'), pts.count);
        gl.uniform1f(S.u('uL'), pts.length);
        gl.uniform1f(S.u('uInner'), node.inner);
        gl.uniform1f(S.u('uFar'), far);
        gl.uniform1f(S.u('uMaxD'), reach);
        gl.uniform1f(S.u('uFlat'), node.flat ?? -1);
        gl.uniform1f(S.u('uS0'), node.s0);
        gl.uniform1i(S.u('uOutward'), node.outward ? 1 : 0);
        gl.uniform1i(S.u('uHasAlong'), node.along ? 1 : 0);
        gl.uniform1i(S.u('uHasCaps'), caps ? 1 : 0);
        full();
        give(ids);
        if (par) give(par);
        if (caps) give(caps);
        whole();
        return t;
      }
    }
  };

  const rgb = (hex: string): [number, number, number] => {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  };

  return {
    stats,
    sample(form, grid, need) {
      if (grid.nx > ATLAS || grid.ny > ATLAS) throw new Error(`gpu: a ${grid.nx} x ${grid.ny} grid is larger than ${ATLAS}`);
      g = grid;
      whole();
      const t = evaluate(form, need);
      g = grid;
      whole();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const out = new Float32Array(grid.nx * grid.ny);
      const t0 = performance.now();
      gl.readPixels(0, 0, grid.nx, grid.ny, gl.RED, gl.FLOAT, out);
      stats.readMs += performance.now() - t0;
      stats.samples++;
      give(t);
      return out;
    },
    samplePacked(form, grid, need, level) {
      if (grid.nx > ATLAS || grid.ny > ATLAS) throw new Error(`gpu: a ${grid.nx} x ${grid.ny} grid is larger than ${ATLAS}`);
      if (grid.nx & 1) throw new Error('gpu: a packed grid needs an even number of columns');
      g = grid;
      whole();
      const t = evaluate(form, need);
      g = grid;
      const w = grid.nx / 2;
      const flagRows = Math.ceil(grid.ny / 8);
      if (grid.ny + flagRows > ATLAS) throw new Error('gpu: no room above the grid for its tile flags');
      box = [0, 0, w, grid.ny + flagRows];
      pass(P.pack, packed);
      gl.viewport(0, 0, ATLAS, ATLAS);
      bind(P.pack, 'uField', 0, t);
      gl.uniform1f(P.pack.u('uLevel'), level);
      gl.uniform2i(P.pack.u('uN'), grid.nx, grid.ny);
      full();
      const bytes = new Uint8Array(w * (grid.ny + flagRows) * 4);
      const t0 = performance.now();
      gl.readPixels(0, 0, w, grid.ny + flagRows, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      stats.readMs += performance.now() - t0;
      stats.samples++;
      give(t);
      whole();
      return {
        v: new Int16Array(bytes.buffer, 0, grid.nx * grid.ny),
        tiles: { flags: bytes.subarray(w * grid.ny * 4), perRow: w, stride: 4, across: 16, up: 8 },
      };
    },
    render(layers, opts) {
      const { view, width } = opts;
      const px = (view.x1 - view.x0) / width;
      const height = Math.round((view.y1 - view.y0) / px);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const grid: Grid = { x0: view.x0 + px / 2, y0: view.y0 + px / 2, cell: px, nx: width, ny: height };
      g = grid;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.scissor(0, 0, width, height);
      const bg = rgb(opts.background ?? '#ffffff');
      gl.clearColor(bg[0], bg[1], bg[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const layer of layers) {
        g = grid;
        whole();
        const t = evaluate(layer.form, px);
        g = grid;
        whole();
        // Nothing of a layer shows beyond its bounds.
        if (Number.isFinite(layer.form.bounds.x0) && !narrow(layer.form.bounds, 2 * px)) {
          whole();
          give(t);
          continue;
        }
        pass(P.paint, null);
        bind(P.paint, 'uField', 0, t);
        const c = rgb(layer.color);
        gl.uniform4f(P.paint.u('uColor'), c[0], c[1], c[2], layer.opacity ?? 1);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        full();
        gl.disable(gl.BLEND);
        give(t);
      }
    },
    reset() {
      for (const t of owned) gl.deleteTexture(t);
      owned.length = 0;
      polys.clear();
      segCache.clear();
      ptsCache.clear();
      tables.clear();
    },
  };
}
