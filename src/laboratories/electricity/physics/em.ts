/** Electrostatics, DC circuits and simple magnetics (SI units). */
import { COULOMB, MU0 } from '../../../data/constants';
import { V3 } from '../../../engine/math/vec';

export interface Charge { x: number; y: number; q: number } // metres, coulombs
export const coulombForce = (q1: number, q2: number, r: number) => (r > 0 ? (COULOMB * Math.abs(q1 * q2)) / (r * r) : NaN);
/** Electric field (V/m) and potential (V); distances are clamped to `core` to avoid singularities. */
export function field(charges: Charge[], x: number, y: number, core = 0.02) {
  let ex = 0, ey = 0, v = 0;
  for (const c of charges) {
    const dx = x - c.x, dy = y - c.y, r = Math.max(Math.hypot(dx, dy), core), k = (COULOMB * c.q) / (r * r * r);
    ex += k * dx; ey += k * dy; v += (COULOMB * c.q) / r;
  }
  return { ex, ey, v, mag: Math.hypot(ex, ey) };
}
export function forceOn(charges: Charge[], i: number): [number, number] {
  const c = charges[i], f = field(charges.filter((_, j) => j !== i), c.x, c.y);
  return [c.q * f.ex, c.q * f.ey];
}
export function potentialEnergy(ch: Charge[]) {
  let u = 0;
  for (let i = 0; i < ch.length; i++) for (let j = i + 1; j < ch.length; j++) u += (COULOMB * ch[i].q * ch[j].q) / Math.max(0.02, Math.hypot(ch[i].x - ch[j].x, ch[i].y - ch[j].y));
  return u;
}
/**
 * Field line through `start`, followed along (dir = +1) or against (−1) the field with RK2.
 * Stops on reaching a charge or leaving the radius `bound`.
 */
export function fieldLine(charges: Charge[], start: [number, number], dir: 1 | -1, step = 0.04, bound = 4, max = 600) {
  const pts: [number, number][] = [start];
  let [x, y] = start;
  for (let i = 0; i < max; i++) {
    const a = field(charges, x, y);
    if (a.mag < 1e-6) break;
    const mx = x + (dir * step * a.ex) / a.mag / 2, my = y + (dir * step * a.ey) / a.mag / 2, b = field(charges, mx, my);
    if (b.mag < 1e-6) break;
    x += (dir * step * b.ex) / b.mag; y += (dir * step * b.ey) / b.mag; pts.push([x, y]);
    if (Math.hypot(x, y) > bound || charges.some((c) => c.q * dir < 0 && Math.hypot(x - c.x, y - c.y) < step * 1.6)) break;
  }
  return pts;
}
// ------------------------------------------------ DC circuit
export interface Branch { resistance: number; closed: boolean }
export interface Circuit { emf: number; internal: number; series: number; branches: Branch[]; closed: boolean }
/**
 * Battery (emf, internal resistance) → switch → series resistor → parallel branches → back.
 * With no branches the parallel section is a wire.
 */
export function solveCircuit(c: Circuit) {
  const live = c.branches.filter((b) => b.closed);
  const open = !c.closed || (c.branches.length > 0 && live.length === 0);
  const rp = c.branches.length === 0 ? 0 : live.length ? 1 / live.reduce((s, b) => s + 1 / Math.max(b.resistance, 1e-9), 0) : Infinity;
  const external = c.series + rp, total = external + c.internal;
  const I = open || total <= 0 ? 0 : c.emf / total;
  const vParallel = open ? 0 : I * (Number.isFinite(rp) ? rp : 0);
  const branches = c.branches.map((b) => { const i = b.closed && !open ? vParallel / Math.max(b.resistance, 1e-9) : 0; return { current: i, voltage: b.closed && !open ? vParallel : 0, power: i * i * b.resistance }; });
  return {
    open, rParallel: rp, rExternal: open ? Infinity : external, rTotal: open ? Infinity : total, current: I,
    vTerminal: open ? c.emf : c.emf - I * c.internal, vSeries: I * c.series, vParallel, branches,
    powerSource: c.emf * I, powerInternal: I * I * c.internal, powerSeries: I * I * c.series,
  };
}
// ------------------------------------------------ induction
/** Flux through one loop of radius a from a coaxial point dipole of moment m at axial distance z. */
export const dipoleFlux = (m: number, a: number, z: number) => (MU0 * m * a * a) / (2 * Math.pow(a * a + z * z, 1.5));
export const dipoleFluxSlope = (m: number, a: number, z: number) => (-1.5 * MU0 * m * a * a * z) / Math.pow(a * a + z * z, 2.5);
/** Faraday's law: EMF = −N dΦ/dt = −N (dΦ/dz)(dz/dt). */
export const inducedEmf = (N: number, m: number, a: number, z: number, dzdt: number) => -N * dipoleFluxSlope(m, a, z) * dzdt;
// ------------------------------------------------ solenoid
/** Exact on-axis field of a finite, tightly wound solenoid centred at z = 0. */
export function solenoidAxis(N: number, I: number, L: number, R: number, z: number) {
  const a = z + L / 2, b = z - L / 2;
  return ((MU0 * N * I) / (2 * L)) * (a / Math.hypot(a, R) - b / Math.hypot(b, R));
}
/** Biot–Savart field of a stack of `loops` circular loops (axis along x) carrying `nI` ampere-turns in total. */
export function loopsField(p: V3, loops: number, nI: number, L: number, R: number, seg = 24): V3 {
  let bx = 0, by = 0, bz = 0;
  const I = nI / loops, k = (MU0 * I) / (4 * Math.PI), dth = (2 * Math.PI) / seg;
  for (let l = 0; l < loops; l++) {
    const x0 = -L / 2 + (L * (l + 0.5)) / loops;
    for (let s = 0; s < seg; s++) {
      const th = (s + 0.5) * dth, cy = R * Math.cos(th), cz = R * Math.sin(th);
      const dlx = 0, dly = -R * Math.sin(th) * dth, dlz = R * Math.cos(th) * dth;
      const rx = p[0] - x0, ry = p[1] - cy, rz = p[2] - cz;
      const r = Math.max(Math.hypot(rx, ry, rz), R * 0.08), c = k / (r * r * r);
      bx += c * (dly * rz - dlz * ry); by += c * (dlz * rx - dlx * rz); bz += c * (dlx * ry - dly * rx);
    }
  }
  return [bx, by, bz];
}
