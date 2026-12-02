/** Planar N-body gravity in AU, years and solar masses (G = 4π²), integrated with velocity-Verlet. */
import { G_AU } from '../../../data/constants';
export interface NBody { id: string; m: number; x: number; y: number; vx: number; vy: number; r: number; alive: boolean }
export interface NSystem { bodies: NBody[]; softening: number; collisions: boolean; adaptive: boolean; merges: number; unstable: boolean; substeps: number }

export const LIMITS = { mass: [1e-9, 100], pos: 100, speed: 200, bodies: 40 } as const;
const cl = (v: number, a: number, b: number, d = 0) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
export function makeBody(b: Partial<NBody> & { id: string }): NBody {
  const m = cl(b.m ?? 1, LIMITS.mass[0], LIMITS.mass[1], 1);
  return { id: b.id, m, x: cl(b.x ?? 0, -LIMITS.pos, LIMITS.pos), y: cl(b.y ?? 0, -LIMITS.pos, LIMITS.pos), vx: cl(b.vx ?? 0, -LIMITS.speed, LIMITS.speed), vy: cl(b.vy ?? 0, -LIMITS.speed, LIMITS.speed), r: b.r ?? 0.025 * Math.cbrt(Math.max(m, 0.001)), alive: true };
}
export const createSystem = (bodies: NBody[], o: Partial<NSystem> = {}): NSystem => ({ bodies, softening: 0.005, collisions: true, adaptive: true, merges: 0, unstable: false, substeps: 1, ...o });

export function accelerations(bodies: NBody[], eps: number): [number[], number[]] {
  const n = bodies.length, ax = new Array(n).fill(0), ay = new Array(n).fill(0), e2 = eps * eps;
  for (let i = 0; i < n; i++) {
    if (!bodies[i].alive) continue;
    for (let j = i + 1; j < n; j++) {
      const a = bodies[i], b = bodies[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy + e2 + 1e-12, k = G_AU / (d2 * Math.sqrt(d2));
      ax[i] += k * b.m * dx; ay[i] += k * b.m * dy; ax[j] -= k * a.m * dx; ay[j] -= k * a.m * dy;
    }
  }
  return [ax, ay];
}
/** Shortest pairwise free-fall time, used to subdivide steps during close encounters. */
function dynamicalTime(s: NSystem) {
  let t = Infinity;
  const b = s.bodies;
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    if (!b[i].alive || !b[j].alive) continue;
    const d2 = (b[j].x - b[i].x) ** 2 + (b[j].y - b[i].y) ** 2 + s.softening ** 2;
    t = Math.min(t, Math.sqrt((d2 * Math.sqrt(d2)) / (G_AU * (b[i].m + b[j].m))));
  }
  return t;
}
function merge(s: NSystem) {
  const b = s.bodies;
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    if (!b[i].alive || !b[j].alive || Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) > b[i].r + b[j].r) continue;
    const [k, d] = b[i].m >= b[j].m ? [b[i], b[j]] : [b[j], b[i]];
    const m = k.m + d.m;
    for (const p of ['x', 'y', 'vx', 'vy'] as const) k[p] = (k[p] * k.m + d[p] * d.m) / m; // conserves momentum
    k.r = Math.cbrt(k.r ** 3 + d.r ** 3); k.m = m; d.alive = false; s.merges++;
  }
}
export function stepSystem(s: NSystem, dt: number) {
  if (s.unstable || !(dt > 0)) return;
  const n = s.adaptive ? Math.min(256, Math.max(1, Math.ceil(dt / (0.03 * dynamicalTime(s))))) : 1;
  s.substeps = n;
  const h = dt / n, b = s.bodies;
  let [ax, ay] = accelerations(b, s.softening);
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < b.length; i++) if (b[i].alive) { b[i].x += b[i].vx * h + 0.5 * ax[i] * h * h; b[i].y += b[i].vy * h + 0.5 * ay[i] * h * h; }
    const [nx, ny] = accelerations(b, s.softening);
    for (let i = 0; i < b.length; i++) if (b[i].alive) { b[i].vx += 0.5 * (ax[i] + nx[i]) * h; b[i].vy += 0.5 * (ay[i] + ny[i]) * h; }
    ax = nx; ay = ny;
    if (s.collisions) { const before = s.merges; merge(s); if (s.merges !== before) [ax, ay] = accelerations(b, s.softening); }
  }
  // Safeguard: stop rather than display garbage if the integration blows up.
  if (b.some((p) => p.alive && !(Math.abs(p.x) < 1e5 && Math.abs(p.y) < 1e5 && Math.hypot(p.vx, p.vy) < 1e5))) s.unstable = true;
}
export function diagnostics(s: NSystem) {
  let kinetic = 0, potential = 0, px = 0, py = 0, L = 0, M = 0, cx = 0, cy = 0;
  const b = s.bodies.filter((p) => p.alive);
  b.forEach((p, i) => {
    kinetic += 0.5 * p.m * (p.vx ** 2 + p.vy ** 2); px += p.m * p.vx; py += p.m * p.vy; L += p.m * (p.x * p.vy - p.y * p.vx); M += p.m; cx += p.m * p.x; cy += p.m * p.y;
    for (let j = i + 1; j < b.length; j++) potential -= (G_AU * p.m * b[j].m) / Math.sqrt((p.x - b[j].x) ** 2 + (p.y - b[j].y) ** 2 + s.softening ** 2);
  });
  return { kinetic, potential, energy: kinetic + potential, px, py, L, mass: M, com: [M ? cx / M : 0, M ? cy / M : 0] as [number, number], count: b.length };
}
