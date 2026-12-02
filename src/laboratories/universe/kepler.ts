import { Body, bodyById } from '../../data/celestial';
import { G, DAY } from '../../data/constants';
import { DEG } from '../../engine/math/vec';

/** Solve Kepler's equation M = E − e sin E by Newton iteration (0 ≤ e < 1). */
export function solveKepler(M: number, e: number): number {
  const m = Math.atan2(Math.sin(M), Math.cos(M));
  let E = e < 0.8 ? m : Math.PI * Math.sign(m || 1);
  for (let i = 0; i < 40; i++) {
    const d = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-12) break;
  }
  return E;
}
/** Planar two-body position (m) relative to the parent, `days` after J2000 (1 Jan 2000, 12:00). */
export function orbitState(b: Body, days: number) {
  if (!b.parent) return { x: 0, y: 0, r: 0, speed: 0 };
  const M = (b.L0 - b.peri) * DEG + (2 * Math.PI * days * DAY) / b.period;
  const E = solveKepler(M, b.e);
  const xp = b.a * (Math.cos(E) - b.e), yp = b.a * Math.sqrt(1 - b.e * b.e) * Math.sin(E);
  const w = b.peri * DEG;
  const x = xp * Math.cos(w) - yp * Math.sin(w), y = xp * Math.sin(w) + yp * Math.cos(w);
  const r = Math.hypot(x, y);
  const mu = G * (bodyById(b.parent).mass + b.mass);
  return { x, y, r, speed: Math.sqrt(mu * (2 / r - 1 / b.a)) };
}
export const surfaceGravity = (mass: number, radius: number) => (G * mass) / (radius * radius);
export const escapeSpeed = (mass: number, radius: number) => Math.sqrt((2 * G * mass) / radius);
