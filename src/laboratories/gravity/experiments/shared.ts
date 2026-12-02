import { Scene, SURF, Material } from '../../../engine/renderer/scene';
import { V3 } from '../../../engine/math/vec';
export const PALETTE: V3[] = [[0.45, 0.85, 1], [1, 0.66, 0.35], [0.75, 0.6, 1], [0.5, 1, 0.7], [1, 0.5, 0.6], [0.95, 0.9, 0.5], [0.6, 0.75, 1], [1, 0.8, 0.8]];
export const PLANET_MATS: Material[] = [
  { color: [0.03, 0.13, 0.36], color2: [0.14, 0.3, 0.1], surface: SURF.earth },
  { color: [0.55, 0.2, 0.09], color2: [0.82, 0.45, 0.22], surface: SURF.mars },
  { color: [0.62, 0.44, 0.3], color2: [0.92, 0.84, 0.7], surface: SURF.gas },
  { color: [0.65, 0.7, 0.75], color2: [0.93, 0.95, 1], surface: SURF.ice },
  { color: [0.45, 0.41, 0.37], color2: [0.72, 0.66, 0.58], surface: SURF.rock },
  { color: [0.1, 0.23, 0.68], color2: [0.3, 0.5, 0.92], surface: SURF.gas },
  { color: [0.82, 0.62, 0.36], color2: [0.96, 0.86, 0.62], surface: SURF.gas },
  { color: [0.36, 0.35, 0.34], color2: [0.7, 0.69, 0.66], surface: SURF.moon },
];
export function star(g: Scene, pos: V3, r: number, time: number, o?: { id?: string; drag?: boolean }, cool = 0) {
  const c: V3 = cool > 0.5 ? [1, 0.32, 0.08] : [1, 0.55, 0.14], c2: V3 = cool > 0.5 ? [1, 0.65, 0.3] : [1, 0.9, 0.55];
  g.sphere(pos, r, { color: c, color2: c2, surface: SURF.star, emissive: 0.25 }, { ...o, rot: [0, time * 0.05, 0] });
  g.sprite(pos, c, r * 3.6, 0.35); g.sprite(pos, c2, r * 1.8, 0.28);
}
/** Fixed-length history used for orbit trails. */
export function pushTrail(t: V3[], p: V3, max: number, minStep: number) {
  const last = t[t.length - 1];
  if (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) >= minStep) { t.push(p); if (t.length > max) t.shift(); }
}
