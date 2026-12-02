/** SI physical constants (CODATA 2018) and astronomical reference values. */
export const G = 6.6743e-11;              // m³ kg⁻¹ s⁻²
export const C = 299_792_458;             // m s⁻¹
export const COULOMB = 8.9875517923e9;    // N m² C⁻²
export const MU0 = 1.25663706212e-6;      // N A⁻²
export const M_SUN = 1.98892e30;          // kg
export const M_EARTH = 5.9722e24;         // kg
export const M_MOON = 7.342e22;           // kg
export const R_EARTH = 6.371e6;           // m
export const AU = 1.495978707e11;         // m
export const DAY = 86400;                 // s
export const YEAR = 365.25 * DAY;         // s
export const EARTH_MOON_DISTANCE = 3.844e8; // m
/** Gravitational constant in AU³ M☉⁻¹ yr⁻² (Kepler: 4π²). */
export const G_AU = 4 * Math.PI * Math.PI;
/** Earth masses per solar mass. */
export const EARTHS_PER_SUN = M_SUN / M_EARTH;
