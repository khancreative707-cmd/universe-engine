/** Textbook fluid relations (SI units). These are analytic and lumped models, not computational fluid dynamics. */
export const P_ATM = 101325;
export const WATER_VAPOUR_20C = 2339;
export const LAMINAR_LIMIT = 2300;

export interface Fluid { label: string; density: number; viscosity: number }
/** Approximate values near 20 °C. Honey varies widely with composition. */
export const FLUIDS: Record<string, Fluid> = {
  water: { label: 'Fresh water', density: 998, viscosity: 0.001002 },
  seawater: { label: 'Seawater', density: 1025, viscosity: 0.00108 },
  ethanol: { label: 'Ethanol', density: 789, viscosity: 0.0012 },
  oil: { label: 'Olive oil', density: 911, viscosity: 0.084 },
  glycerin: { label: 'Glycerine', density: 1261, viscosity: 1.41 },
  honey: { label: 'Honey', density: 1420, viscosity: 10 },
  mercury: { label: 'Mercury', density: 13534, viscosity: 0.00155 },
  air: { label: 'Air', density: 1.204, viscosity: 0.0000181 },
};

const finite = (v: number, d = 0) => (Number.isFinite(v) ? v : d);
export const gaugePressure = (density: number, g: number, depth: number) => finite(Math.max(0, density) * g * Math.max(0, depth));
export const absolutePressure = (density: number, g: number, depth: number) => P_ATM + gaugePressure(density, g, depth);
export const buoyantForce = (density: number, g: number, volume: number) => finite(Math.max(0, density) * g * Math.max(0, volume));
/** Torricelli: ideal exit speed through a small hole under a liquid head. */
export const effluxSpeed = (g: number, head: number) => Math.sqrt(2 * Math.max(0, g) * Math.max(0, head));
/** Horizontal distance reached by that jet when the hole is `height` above the ground. */
export const jetRange = (head: number, height: number) => 2 * Math.sqrt(Math.max(0, head) * Math.max(0, height));

// ───────────── floating and sinking cubes
export interface Body { y: number; v: number }
export const submergedFraction = (centreY: number, size: number, surfaceY: number) => Math.min(1, Math.max(0, (surfaceY - (centreY - size / 2)) / size));
export function bodyForces(b: Body, size: number, density: number, fluid: number, g: number, surfaceY: number) {
  const volume = size ** 3, mass = density * volume, fraction = submergedFraction(b.y, size, surfaceY);
  const weight = mass * g, buoyancy = buoyantForce(fluid, g, volume * fraction);
  return { volume, mass, fraction, weight, buoyancy, net: buoyancy - weight };
}
/**
 * Vertical motion of a cube with buoyancy, added mass (coefficient 0.5), quadratic form drag and a
 * light linear damping that stands in for wave-making losses. Drag is solved implicitly for stability.
 */
export function bodyStep(b: Body, size: number, density: number, fluid: number, g: number, surfaceY: number, floorY: number, dt: number) {
  const f = bodyForces(b, size, density, fluid, g, surfaceY), area = size * size;
  const inertia = f.mass + 0.5 * fluid * f.volume * f.fraction;
  if (!(inertia > 0)) return f;
  const linear = 0.3 * Math.sqrt(fluid * g * area * (f.mass + 0.5 * fluid * f.volume)) * f.fraction;
  const quadratic = 0.5 * 1.05 * fluid * area * f.fraction * Math.abs(b.v);
  b.v = (b.v + (f.net / inertia) * dt) / (1 + ((linear + quadratic) / inertia) * dt);
  b.y += b.v * dt;
  const bottom = floorY + size / 2;
  if (b.y <= bottom) { b.y = bottom; if (b.v < 0) b.v = 0; }
  return f;
}

// ───────────── Venturi (steady, incompressible, inviscid)
export function venturi(density: number, g: number, inletSpeed: number, diameterRatio: number, inletPressure: number, rise: number) {
  const ratio = Math.min(1, Math.max(0.05, diameterRatio));
  const speed = inletSpeed / (ratio * ratio);
  const pressure = inletPressure + 0.5 * density * (inletSpeed ** 2 - speed ** 2) - density * g * rise;
  return { speed, pressure, drop: inletPressure - pressure };
}
export const totalPressure = (density: number, g: number, pressure: number, speed: number, height: number) => pressure + 0.5 * density * speed * speed + density * g * height;

// ───────────── Hagen–Poiseuille pipe flow
export function poiseuille(viscosity: number, density: number, radius: number, length: number, dp: number) {
  const mu = Math.max(1e-9, viscosity), R = Math.max(0, radius), L = Math.max(1e-9, length);
  const centre = (dp * R * R) / (4 * mu * L), mean = centre / 2, flow = mean * Math.PI * R * R;
  const reynolds = (density * Math.abs(mean) * 2 * R) / mu;
  return { centre, mean, flow, reynolds, wallShear: (dp * R) / (2 * L), laminar: reynolds < LAMINAR_LIMIT };
}
export const profile = (centre: number, r: number, radius: number) => (radius > 0 ? centre * Math.max(0, 1 - (r / radius) ** 2) : 0);
