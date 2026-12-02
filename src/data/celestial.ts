/** Reference values rounded from the NASA Planetary Fact Sheets. */
export interface Body {
  id: string; name: string; kind: string; parent: string | null;
  mass: number; radius: number;               // kg, m
  a: number; e: number; period: number;       // m, -, s (about parent)
  L0: number; peri: number;                   // J2000 mean longitude & longitude of perihelion, degrees
  color: [number, number, number]; color2: [number, number, number];
  surface: number; blurb: string; rings?: boolean; atmosphere?: [number, number, number];
}
const D = 86400;
export const BODIES: Body[] = [
  { id: 'sun', name: 'Sun', kind: 'G-type main-sequence star', parent: null, mass: 1.98892e30, radius: 6.957e8, a: 0, e: 0, period: 0, L0: 0, peri: 0, color: [1, 0.62, 0.22], color2: [1, 0.9, 0.55], surface: 4, blurb: 'Holds 99.86 % of the Solar System’s mass, so every planet orbits close to a fixed central body.' },
  { id: 'mercury', name: 'Mercury', kind: 'Terrestrial planet', parent: 'sun', mass: 3.301e23, radius: 2.4397e6, a: 5.791e10, e: 0.2056, period: 87.969 * D, L0: 252.25, peri: 77.46, color: [0.45, 0.41, 0.37], color2: [0.68, 0.63, 0.56], surface: 18, blurb: 'The most eccentric planetary orbit: its speed varies from about 39 to 59 km/s.' },
  { id: 'venus', name: 'Venus', kind: 'Terrestrial planet', parent: 'sun', mass: 4.867e24, radius: 6.0518e6, a: 1.0821e11, e: 0.0068, period: 224.70 * D, L0: 181.98, peri: 131.6, color: [0.82, 0.62, 0.36], color2: [0.96, 0.86, 0.62], surface: 20, blurb: 'A thick CO₂ atmosphere hides the surface and traps heat.', atmosphere: [0.95, 0.75, 0.4] },
  { id: 'earth', name: 'Earth', kind: 'Terrestrial planet', parent: 'sun', mass: 5.9722e24, radius: 6.371e6, a: 1.495979e11, e: 0.0167, period: 365.256 * D, L0: 100.46, peri: 102.94, color: [0.03, 0.13, 0.34], color2: [0.14, 0.3, 0.1], surface: 2, blurb: 'The reference body for planetary masses and radii.', atmosphere: [0.3, 0.55, 1] },
  { id: 'mars', name: 'Mars', kind: 'Terrestrial planet', parent: 'sun', mass: 6.417e23, radius: 3.3895e6, a: 2.2794e11, e: 0.0934, period: 686.98 * D, L0: 355.45, peri: 336.04, color: [0.55, 0.2, 0.09], color2: [0.82, 0.45, 0.22], surface: 5, blurb: 'Low mass and radius give it less than half of Earth’s escape velocity.', atmosphere: [0.8, 0.45, 0.3] },
  { id: 'jupiter', name: 'Jupiter', kind: 'Gas giant', parent: 'sun', mass: 1.898e27, radius: 6.9911e7, a: 7.7857e11, e: 0.0489, period: 4332.59 * D, L0: 34.4, peri: 14.73, color: [0.62, 0.44, 0.3], color2: [0.92, 0.84, 0.7], surface: 16, blurb: 'More than twice the mass of all the other planets combined.' },
  { id: 'saturn', name: 'Saturn', kind: 'Gas giant', parent: 'sun', mass: 5.683e26, radius: 5.8232e7, a: 1.4335e12, e: 0.0565, period: 10759.22 * D, L0: 49.95, peri: 92.6, color: [0.72, 0.6, 0.38], color2: [0.94, 0.86, 0.64], surface: 21, blurb: 'Its rings are countless ice particles, each on its own Keplerian orbit.', rings: true },
  { id: 'uranus', name: 'Uranus', kind: 'Ice giant', parent: 'sun', mass: 8.681e25, radius: 2.5362e7, a: 2.8725e12, e: 0.0457, period: 30688.5 * D, L0: 313.24, peri: 170.96, color: [0.36, 0.7, 0.74], color2: [0.62, 0.86, 0.88], surface: 22, blurb: 'Rotates on its side, with an axial tilt of about 98°.', atmosphere: [0.5, 0.85, 0.95] },
  { id: 'neptune', name: 'Neptune', kind: 'Ice giant', parent: 'sun', mass: 1.0241e26, radius: 2.4622e7, a: 4.4951e12, e: 0.0113, period: 60182 * D, L0: 304.88, peri: 44.96, color: [0.1, 0.23, 0.68], color2: [0.28, 0.48, 0.9], surface: 22, blurb: 'Found in 1846 where Newtonian gravity predicted an unseen planet.', atmosphere: [0.3, 0.45, 1] },
  { id: 'moon', name: 'Moon', kind: 'Natural satellite', parent: 'earth', mass: 7.342e22, radius: 1.7374e6, a: 3.844e8, e: 0.0549, period: 27.322 * D, L0: 218.32, peri: 83.35, color: [0.36, 0.35, 0.34], color2: [0.7, 0.69, 0.66], surface: 7, blurb: 'Tidally locked: it rotates once per orbit and keeps one face toward Earth.' },
  { id: 'io', name: 'Io', kind: 'Natural satellite', parent: 'jupiter', mass: 8.932e22, radius: 1.8216e6, a: 4.218e8, e: 0.0041, period: 1.769 * D, L0: 0, peri: 0, color: [0.75, 0.58, 0.16], color2: [0.95, 0.86, 0.45], surface: 19, blurb: 'Tidal flexing makes it the most volcanically active body known.' },
  { id: 'europa', name: 'Europa', kind: 'Natural satellite', parent: 'jupiter', mass: 4.8e22, radius: 1.5608e6, a: 6.711e8, e: 0.009, period: 3.551 * D, L0: 90, peri: 0, color: [0.65, 0.58, 0.48], color2: [0.93, 0.9, 0.84], surface: 6, blurb: 'An ice shell over a probable global ocean.' },
  { id: 'ganymede', name: 'Ganymede', kind: 'Natural satellite', parent: 'jupiter', mass: 1.482e23, radius: 2.6341e6, a: 1.0704e9, e: 0.0013, period: 7.155 * D, L0: 200, peri: 0, color: [0.36, 0.32, 0.28], color2: [0.66, 0.62, 0.56], surface: 7, blurb: 'The largest moon in the Solar System, wider than Mercury.' },
  { id: 'titan', name: 'Titan', kind: 'Natural satellite', parent: 'saturn', mass: 1.345e23, radius: 2.5747e6, a: 1.2219e9, e: 0.0288, period: 15.945 * D, L0: 120, peri: 0, color: [0.7, 0.47, 0.15], color2: [0.88, 0.66, 0.3], surface: 20, blurb: 'The only moon with a dense atmosphere.', atmosphere: [0.9, 0.6, 0.2] },
];
export const bodyById = (id: string) => BODIES.find((b) => b.id === id)!;
