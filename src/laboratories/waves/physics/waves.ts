/** Linear waves. Angles in radians, SI units. */
export const wavelength = (speed: number, f: number) => speed / f;
export const travelling = (x: number, t: number, A: number, f: number, lambda: number, phase = 0) => A * Math.sin(2 * Math.PI * (x / lambda - f * t) + phase);
/** Resultant amplitude of two same-frequency waves with amplitudes a1, a2 and phase difference dphi. */
export const resultant = (a1: number, a2: number, dphi: number) => Math.sqrt(Math.max(0, a1 * a1 + a2 * a2 + 2 * a1 * a2 * Math.cos(dphi)));
export type Ends = 'fixed' | 'open';
/** Frequency of the n-th mode: fixed–fixed f = nv/2L; fixed–free f = (2n−1)v/4L. */
export const modeFrequency = (n: number, v: number, L: number, ends: Ends) => (ends === 'fixed' ? (n * v) / (2 * L) : ((2 * n - 1) * v) / (4 * L));
export const modeWavelength = (n: number, L: number, ends: Ends) => (ends === 'fixed' ? (2 * L) / n : (4 * L) / (2 * n - 1));
/** Standing wave as the sum of the incident and reflected travelling waves. */
export function standing(x: number, t: number, A: number, lambda: number, f: number) {
  const k = (2 * Math.PI) / lambda, w = 2 * Math.PI * f;
  const incident = A * Math.sin(k * x - w * t), reflected = A * Math.sin(k * x + w * t);
  return { incident, reflected, total: incident + reflected };
}
/** Gaussian pulse reflecting at x = L (method of images). A fixed end inverts it. */
export function pulse(x: number, t: number, v: number, L: number, fixed: boolean, width = L / 18) {
  const g = (u: number) => Math.exp(-((u / width) ** 2));
  const incident = g(x - v * t + 3 * width), reflected = (fixed ? -1 : 1) * g(2 * L - x - v * t + 3 * width);
  return { incident, reflected, total: incident + reflected };
}
/**
 * Doppler shift for a source moving along +x at speed vs through still air (speed c),
 * heard by a stationary observer at (ox, oy). Source position is x(t) = x0 + vs·t.
 * Returns each arrival (two are possible once supersonic) from its retarded emission time.
 */
export function doppler(f: number, c: number, vs: number, x0: number, ox: number, oy: number, t: number) {
  const dx = ox - x0;
  // |observer − source(te)| = c (t − te)  →  quadratic in te
  const a = vs * vs - c * c, b = -2 * dx * vs + 2 * c * c * t, k = dx * dx + oy * oy - c * c * t * t;
  let roots: number[];
  if (Math.abs(a) < 1e-9) roots = Math.abs(b) < 1e-12 ? [] : [-k / b];
  else { const d = b * b - 4 * a * k; roots = d < 0 ? [] : [(-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a)]; }
  return roots.filter((te) => te <= t + 1e-12).map((te) => {
    const rx = ox - (x0 + vs * te), r = Math.hypot(rx, oy), cos = r > 1e-9 ? rx / r : 1;
    const denom = c - vs * cos;
    return { te, cos, frequency: Math.abs(denom) < 1e-9 ? Infinity : Math.abs((f * c) / denom) };
  });
}
export const machAngle = (c: number, v: number) => (v > c ? Math.asin(c / v) : NaN);
