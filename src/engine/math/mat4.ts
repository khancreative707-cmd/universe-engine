import { V3, sub, norm, cross, dot } from './vec';
export type M4 = Float32Array;

export function perspective(fovy: number, aspect: number, near: number, far: number): M4 {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
export function lookAt(eye: V3, target: V3, up: V3): M4 {
  const z = norm(sub(eye, target)), x = norm(cross(up, z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
export function multiply(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
/** Model matrix from translation, XYZ Euler rotation (applied X, then Y, then Z) and scale. */
export function compose(p: V3, r: V3, s: V3, out = new Float32Array(16)): M4 {
  const [cx, cy, cz] = [Math.cos(r[0]), Math.cos(r[1]), Math.cos(r[2])];
  const [sx, sy, sz] = [Math.sin(r[0]), Math.sin(r[1]), Math.sin(r[2])];
  out[0] = cz * cy * s[0]; out[1] = sz * cy * s[0]; out[2] = -sy * s[0]; out[3] = 0;
  out[4] = (cz * sy * sx - sz * cx) * s[1]; out[5] = (sz * sy * sx + cz * cx) * s[1]; out[6] = cy * sx * s[1]; out[7] = 0;
  out[8] = (cz * sy * cx + sz * sx) * s[2]; out[9] = (sz * sy * cx - cz * sx) * s[2]; out[10] = cy * cx * s[2]; out[11] = 0;
  out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
  return out;
}
/** Model matrix whose local +Y axis runs from a to b with length |b-a| (unit-height meshes). */
export function segmentMatrix(a: V3, b: V3, radius: number): M4 {
  const d = sub(b, a), l = Math.hypot(d[0], d[1], d[2]);
  const y = norm(d), ref: V3 = Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const x = norm(cross(ref, y)), z = cross(x, y);
  return new Float32Array([x[0] * radius, x[1] * radius, x[2] * radius, 0, y[0] * l, y[1] * l, y[2] * l, 0,
    z[0] * radius, z[1] * radius, z[2] * radius, 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1]);
}
export function transformPoint(m: M4, p: V3): [number, number, number, number] {
  const [x, y, z] = p;
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]];
}
