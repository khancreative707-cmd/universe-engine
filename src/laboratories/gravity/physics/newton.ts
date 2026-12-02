import { G } from '../../../data/constants';
/** Newton's law of universal gravitation, F = G·m1·m2 / r². Returns newtons. */
export function gravitationalForce(m1: number, m2: number, r: number, g = G): number {
  if (!(r > 0) || !(m1 >= 0) || !(m2 >= 0)) return NaN;
  return (g * m1 * m2) / (r * r);
}
/** Radius of a uniform sphere (m). */
export const sphereRadius = (mass: number, density: number) => Math.cbrt((3 * mass) / (4 * Math.PI * density));
export const escapeVelocity = (M: number, r: number, g = G) => Math.sqrt((2 * g * M) / r);
export const circularVelocity = (M: number, r: number, g = G) => Math.sqrt((g * M) / r);
