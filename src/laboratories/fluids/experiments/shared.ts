import type { ParamSpec } from '../../../engine/simulation/types';
import { FLUIDS } from '../physics/fluids';
import { Scene, SURF } from '../../../engine/renderer/scene';
import { V3 } from '../../../engine/math/vec';

export const AQUA: V3 = [0.2, 0.72, 0.95], AMBER: V3 = [1, 0.66, 0.28], ROSE: V3 = [1, 0.42, 0.5], PALE: V3 = [0.75, 0.9, 1];
export const chamber = (g: Scene, floorY = 0) => { g.studio(); g.tint = [0.18, 0.62, 0.95]; g.floor(floorY, 34, [0.01, 0.022, 0.038], [0.06, 0.31, 0.5]); };

/** A fluid preset that fills in density (and viscosity), leaving both editable. */
export const fluidSelect = (keys: string[], viscosity = false): ParamSpec => ({
  key: 'fluid', label: 'Fluid', type: 'select',
  options: [...keys.map((k) => ({ value: k, label: FLUIDS[k].label })), { value: 'custom', label: 'Custom' }],
  expand: (v: string) => (FLUIDS[v] ? { rho: FLUIDS[v].density, ...(viscosity ? { mu: FLUIDS[v].viscosity } : {}) } : {}),
});
export const fluidName = (key: string, density: number) => (FLUIDS[key] && Math.abs(FLUIDS[key].density - density) < 0.5 ? FLUIDS[key].label : 'Custom fluid');
export const fluidColor = (density: number): V3 => (density > 8000 ? [0.62, 0.66, 0.74] : density > 1200 ? [0.45, 0.4, 0.9] : density < 950 ? [0.75, 0.62, 0.2] : [0.06, 0.42, 0.75]);

/** Open glass tank with liquid up to `level`, centred on x = z = 0, standing on y = 0. */
export function tank(g: Scene, width: number, height: number, depth: number, level: number, color: V3, opacity = 0.14) {
  const hw = width / 2, hd = depth / 2, frame: V3 = [0.5, 0.75, 1];
  g.box([0, -0.12, 0], [width + 0.4, 0.24, depth + 0.4], { color: [0.05, 0.07, 0.12], metal: 0.8, rough: 0.35, surface: SURF.brushed });
  if (level > 0.01) {
    g.box([0, level / 2, 0], [width - 0.06, level, depth - 0.06], { color, surface: SURF.glass, opacity, emissive: 0.05 });
    for (const z of [-hd, hd]) g.line([-hw, level, z], [hw, level, z], PALE, 2, 0.85, true);
    for (const x of [-hw, hw]) g.line([x, level, -hd], [x, level, hd], PALE, 2, 0.85, true);
  }
  for (const x of [-hw, hw]) for (const z of [-hd, hd]) g.line([x, 0, z], [x, height, z], frame, 1.4, 0.55);
  for (const z of [-hd, hd]) { g.line([-hw, height, z], [hw, height, z], frame, 1.4, 0.55); g.line([-hw, 0, z], [hw, 0, z], frame, 1.4, 0.55); }
  for (const x of [-hw, hw]) { g.line([x, height, -hd], [x, height, hd], frame, 1.4, 0.55); g.line([x, 0, -hd], [x, 0, hd], frame, 1.4, 0.55); }
}
