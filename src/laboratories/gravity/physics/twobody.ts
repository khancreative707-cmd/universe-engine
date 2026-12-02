/** Planar two-body problem about a fixed centre with gravitational parameter mu. */
export interface Elements { energy: number; h: number; e: number; a: number; rp: number; ra: number; period: number; argp: number }
export function elements(x: number, y: number, vx: number, vy: number, mu: number): Elements {
  const r = Math.hypot(x, y), v2 = vx * vx + vy * vy;
  const energy = v2 / 2 - mu / r;                 // specific orbital energy
  const h = x * vy - y * vx;                      // specific angular momentum
  const ex = (vy * h) / mu - x / r, ey = (-vx * h) / mu - y / r;
  const e = Math.hypot(ex, ey);
  const a = Math.abs(energy) < 1e-12 * (mu / r) ? Infinity : -mu / (2 * energy);
  const rp = (h * h) / mu / (1 + e);
  const bound = energy < 0 && e < 1;
  return { energy, h, e, a, rp, ra: bound ? a * (1 + e) : Infinity, period: bound ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity, argp: Math.atan2(ey, ex) };
}
export type Outcome = 'returns' | 'orbit' | 'escapes';
/**
 * Fate of an object launched from radius r0 ≥ R at `angle` (radians) above the local horizontal,
 * around a spherical body of radius R with no atmosphere or thrust.
 */
export function launchOutcome(mu: number, R: number, r0: number, speed: number, angle: number): Outcome {
  const el = elements(0, r0, speed * Math.cos(angle), speed * Math.sin(angle), mu);
  if (el.energy >= -1e-12 * (mu / r0)) return angle < -1e-9 && el.rp < R ? 'returns' : 'escapes';
  return el.rp >= R * (1 - 1e-6) && (r0 > R * (1 + 1e-9) || Math.abs(angle) < 1e-9) ? 'orbit' : 'returns';
}
/** One velocity-Verlet step for a test particle; `accel` may depend on time. */
export function verletStep(s: { x: number; y: number; vx: number; vy: number }, dt: number, accel: (x: number, y: number, t: number) => [number, number], t = 0) {
  const [ax, ay] = accel(s.x, s.y, t);
  s.x += s.vx * dt + 0.5 * ax * dt * dt; s.y += s.vy * dt + 0.5 * ay * dt * dt;
  const [bx, by] = accel(s.x, s.y, t + dt);
  s.vx += 0.5 * (ax + bx) * dt; s.vy += 0.5 * (ay + by) * dt;
}
export const central = (mu: number) => (x: number, y: number): [number, number] => { const r = Math.hypot(x, y), k = -mu / (r * r * r); return [k * x, k * y]; };
