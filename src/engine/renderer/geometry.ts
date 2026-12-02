import { rng } from '../math/rng';
export interface Geometry { positions: Float32Array; normals: Float32Array; indices: Uint32Array; colors?: Float32Array }
const make = (p: number[], n: number[], i: number[]): Geometry => ({ positions: new Float32Array(p), normals: new Float32Array(n), indices: new Uint32Array(i) });

export function sphere(seg = 64, rings = 40): Geometry {
  const p: number[] = [], idx: number[] = [];
  for (let y = 0; y <= rings; y++) {
    const th = (y / rings) * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const ph = (x / seg) * Math.PI * 2;
      p.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
    }
  }
  for (let y = 0; y < rings; y++) for (let x = 0; x < seg; x++) {
    const a = y * (seg + 1) + x, b = a + seg + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return make(p, p.slice(), idx);
}
/** Unit cube centred on the origin (edge length 1). */
export function box(): Geometry {
  const p: number[] = [], n: number[] = [], idx: number[] = [];
  const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  faces.forEach(([nn, u, v], f) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.push(...[0, 1, 2].map((k) => (nn[k] + u[k] * a + v[k] * b) * 0.5));
      n.push(...nn);
    }
    const o = f * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  return make(p, n, idx);
}
/** Frustum along +Y, height 1 centred on origin, radii r0 (bottom) and r1 (top). */
export function cylinder(r0 = 1, r1 = 1, seg = 32, caps = true): Geometry {
  const p: number[] = [], n: number[] = [], idx: number[] = [];
  const slope = r0 - r1;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(1, slope);
    p.push(c * r0, -0.5, s * r0, c * r1, 0.5, s * r1);
    n.push(c / l, slope / l, s / l, c / l, slope / l, s / l);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  if (caps) for (const [y, r, dir] of [[-0.5, r0, -1], [0.5, r1, 1]]) {
    if (r <= 0) continue;
    const c = p.length / 3;
    p.push(0, y, 0); n.push(0, dir, 0);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; p.push(Math.cos(a) * r, y, Math.sin(a) * r); n.push(0, dir, 0); }
    for (let i = 0; i < seg; i++) dir > 0 ? idx.push(c, c + i + 2, c + i + 1) : idx.push(c, c + i + 1, c + i + 2);
  }
  return make(p, n, idx);
}
/** Torus in the XZ plane with major radius 1. */
export function torus(tube = 0.1, seg = 72, sides = 14): Geometry {
  const p: number[] = [], n: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    for (let j = 0; j <= sides; j++) {
      const b = (j / sides) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
      p.push(Math.cos(a) * (1 + tube * cb), tube * sb, Math.sin(a) * (1 + tube * cb));
      n.push(Math.cos(a) * cb, sb, Math.sin(a) * cb);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return make(p, n, idx);
}
/** Flat annulus in XZ, outer radius 1. */
export function annulus(inner = 0.55, seg = 128): Geometry {
  const p: number[] = [], n: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    p.push(c * inner, 0, s * inner, c, 0, s); n.push(0, 1, 0, 0, 1, 0);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return make(p, n, idx);
}
/** 2×2 plane in XZ facing +Y. */
export const plane = (): Geometry => make([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2]);

/** Faceted, irregular rock for asteroid fields. */
export function rock(seed = 3): Geometry {
  const base = sphere(9, 6), r = rng(seed), seen = new Map<string, number>();
  const pos = base.positions;
  for (let i = 0; i < pos.length; i += 3) {
    const k = [pos[i], pos[i + 1], pos[i + 2]].map((v) => v.toFixed(3)).join().replace(/-0\.000/g, '0.000');
    if (!seen.has(k)) seen.set(k, 0.65 + r() * 0.7);
    const s = seen.get(k)!;
    pos[i] *= s; pos[i + 1] *= s; pos[i + 2] *= s;
  }
  const p: number[] = [], n: number[] = [], idx: number[] = [];
  for (let t = 0; t < base.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => { const i = base.indices[t + k] * 3; return [pos[i], pos[i + 1], pos[i + 2]]; });
    const a = v[1].map((x, k) => x - v[0][k]), b = v[2].map((x, k) => x - v[0][k]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(c[0], c[1], c[2]) || 1;
    for (const q of v) { idx.push(p.length / 3); p.push(...q); n.push(c[0] / l, c[1] / l, c[2] / l); }
  }
  return make(p, n, idx);
}
