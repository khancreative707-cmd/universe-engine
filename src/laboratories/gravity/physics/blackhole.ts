/** Non-rotating, uncharged (Schwarzschild) black hole. */
import { G, C } from '../../../data/constants';
export const schwarzschildRadius = (mass: number) => (2 * G * mass) / (C * C);
export const photonSphere = (mass: number) => 1.5 * schwarzschildRadius(mass);
export const isco = (mass: number) => 3 * schwarzschildRadius(mass);
/** Apparent shadow radius seen by a distant observer, √27·GM/c². */
export const shadowRadius = (mass: number) => (Math.sqrt(27) / 2) * schwarzschildRadius(mass);
/** Clock rate dτ/dt of a static observer at x = r / r_s (> 1). */
export const timeDilation = (x: number) => (x > 1 ? Math.sqrt(1 - 1 / x) : NaN);
/** Locally measured circular orbital speed as a fraction of c; stable orbits exist only for x ≥ 3. */
export const orbitalSpeedFraction = (x: number) => (x > 1.5 ? Math.sqrt(1 / (2 * (x - 1))) : NaN);
export const hawkingTemperature = (mass: number) => (1.054571817e-34 * C ** 3) / (8 * Math.PI * G * mass * 1.380649e-23);
/** Newtonian-form radial tidal acceleration across `height` metres at radius r. */
export const tidal = (mass: number, r: number, height = 2) => (2 * G * mass * height) / r ** 3;
