/** Geometric optics in a plane. */
export type V2 = [number, number];
const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
export const unit = (a: V2): V2 => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
/** Mirror reflection of direction d about unit normal n. */
export const reflect = (d: V2, n: V2): V2 => { const k = 2 * dot(d, n); return [d[0] - k * n[0], d[1] - k * n[1]]; };
/**
 * Vector form of Snell's law. `n` is the unit normal pointing against the incoming ray.
 * Returns null for total internal reflection.
 */
export function refract(d: V2, n: V2, n1: number, n2: number): V2 | null {
  const eta = n1 / n2, cosI = -dot(d, n), k = 1 - eta * eta * (1 - cosI * cosI);
  if (k < 0) return null;
  const c = eta * cosI - Math.sqrt(k);
  return unit([eta * d[0] + c * n[0], eta * d[1] + c * n[1]]);
}
/** Refraction angle in radians, or null beyond the critical angle. */
export const snell = (n1: number, n2: number, theta1: number) => { const s = (n1 / n2) * Math.sin(theta1); return Math.abs(s) > 1 ? null : Math.asin(s); };
export const criticalAngle = (n1: number, n2: number) => (n1 > n2 ? Math.asin(n2 / n1) : null);
/**
 * Wall reflections in a flat light guide, for a ray that enters on the axis.
 * theta is measured from the wall normal; hits sit at x = halfWidth·tanθ·(2k − 1), k = 1, 2, …
 */
export const guideReflections = (length: number, halfWidth: number, theta: number) => Math.max(0, Math.ceil((length / (halfWidth * Math.tan(theta)) + 1) / 2) - 1);
/** Unpolarised Fresnel reflectance. */
export function fresnel(n1: number, n2: number, theta1: number) {
  const t = snell(n1, n2, theta1);
  if (t === null) return 1;
  const c1 = Math.cos(theta1), c2 = Math.cos(t);
  const rs = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2), rp = (n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1);
  return (rs * rs + rp * rp) / 2;
}
// ---------------- dispersion (wavelength in nanometres)
export type Glass = 'bk7' | 'silica' | 'sf11' | 'water';
const SELLMEIER: Record<string, [number[], number[]]> = {
  bk7: [[1.03961212, 0.231792344, 1.01046945], [0.00600069867, 0.0200179144, 103.560653]],
  silica: [[0.6961663, 0.4079426, 0.8974794], [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2]],
  sf11: [[1.73759695, 0.313747346, 1.89878101], [0.013188707, 0.0623068142, 155.23629]],
};
export function refractiveIndex(glass: Glass, nm: number) {
  if (glass === 'water') return 1.3242 + 3120 / (nm * nm); // Cauchy fit for the visible range
  const l2 = (nm / 1000) ** 2, [B, C] = SELLMEIER[glass];
  return Math.sqrt(1 + B.reduce((s, b, i) => s + (b * l2) / (l2 - C[i]), 0));
}
/** Approximate sRGB appearance of a single wavelength, as linear RGB for rendering. */
export function wavelengthColor(nm: number): [number, number, number] {
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; } else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; } else if (nm < 645) { r = 1; g = -(nm - 645) / 65; } else r = 1;
  const f = nm < 420 ? 0.35 + (0.65 * (nm - 380)) / 40 : nm > 680 ? 0.35 + (0.65 * (750 - nm)) / 70 : 1;
  return [Math.pow(Math.max(0, r) * f, 2), Math.pow(Math.max(0, g) * f, 2), Math.pow(Math.max(0, b) * f, 2)];
}
// ---------------- ray tracer
export interface Surface { a: V2; b: V2; kind: 'mirror' | 'glass' | 'stop'; id?: string }
/** Distance along ray o + t·d to segment ab, or null. */
export function hitSegment(o: V2, d: V2, a: V2, b: V2): number | null {
  const ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den, u = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den;
  return t > 1e-7 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
}
/**
 * Trace a ray through mirrors and a convex glass polygon (counter-clockwise vertices) of index
 * `nGlass` in a surrounding medium of index `nOut`. Returns the visited points.
 */
export function trace(origin: V2, dir: V2, surfaces: Surface[], nGlass = 1.5, nOut = 1, far = 20, maxBounce = 12) {
  const points: V2[] = [origin], hits: { id?: string; tir: boolean }[] = [];
  let o = origin, d = unit(dir);
  for (let i = 0; i < maxBounce; i++) {
    let best = Infinity, s: Surface | null = null;
    for (const f of surfaces) { const t = hitSegment(o, d, f.a, f.b); if (t !== null && t < best) { best = t; s = f; } }
    if (!s) { points.push([o[0] + d[0] * far, o[1] + d[1] * far]); break; }
    const p: V2 = [o[0] + d[0] * best, o[1] + d[1] * best];
    points.push(p);
    if (s.kind === 'stop') { hits.push({ id: s.id, tir: false }); break; }
    // Outward normal of a counter-clockwise polygon edge.
    let n = unit([s.b[1] - s.a[1], -(s.b[0] - s.a[0])]);
    const inside = dot(d, n) > 0;
    if (inside) n = [-n[0], -n[1]];
    if (s.kind === 'mirror') { d = reflect(d, n); hits.push({ id: s.id, tir: false }); }
    else {
      const out = refract(d, n, inside ? nGlass : nOut, inside ? nOut : nGlass);
      hits.push({ id: s.id, tir: !out });
      d = out ?? reflect(d, n);
    }
    o = p;
  }
  return { points, direction: d, hits };
}
// ---------------- prism & thin lens
/** Deviation (radians) of a ray through a prism of apex angle A at incidence i1, or null if trapped. */
export function prismDeviation(n: number, A: number, i1: number) {
  const r1 = Math.asin(Math.sin(i1) / n), r2 = A - r1, s = n * Math.sin(r2);
  if (Math.abs(s) > 1) return null;
  return i1 + Math.asin(s) - A;
}
export const minDeviationIncidence = (n: number, A: number) => { const s = n * Math.sin(A / 2); return s > 1 ? null : Math.asin(s); };
/** Thin lens, real-is-positive: 1/f = 1/u + 1/v. f < 0 for a diverging lens. */
export function thinLens(f: number, u: number) {
  const inv = 1 / f - 1 / u, v = Math.abs(inv) < 1e-9 ? Infinity : 1 / inv;
  return { v, m: Number.isFinite(v) ? -v / u : Infinity, real: v > 0 && Number.isFinite(v) };
}
/** Diameter of the blur spot on a screen at distance `screen` behind the lens. */
export const blurDiameter = (aperture: number, v: number, screen: number) => (!Number.isFinite(v) ? aperture : Math.abs(aperture * (1 - screen / v)));
