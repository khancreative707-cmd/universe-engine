import { defineExperiment, Params } from '../../engine/simulation/types';
import { BODIES, Body, bodyById } from '../../data/celestial';
import { orbitState, surfaceGravity, escapeSpeed } from './kepler';
import { Scene, SURF } from '../../engine/renderer/scene';
import { V3, DEG } from '../../engine/math/vec';
import { rng } from '../../engine/math/rng';
import { compose } from '../../engine/math/mat4';
import { AU, DAY, M_EARTH, R_EARTH, G } from '../../data/constants';
import { fmt, q } from '../../utils/format';
import { circularVelocity } from '../gravity/physics/newton';

const orbitRadius = (au: number) => 7.2 * Math.pow(au, 0.55);
const radiusOf = (b: Body) => (b.id === 'sun' ? 2.3 : b.parent === 'sun' ? 0.5 * Math.pow(b.radius / R_EARTH, 0.46) : 0.14 * Math.pow(b.radius / 1.7e6, 0.6));
const MOON_SLOT: Record<string, number> = { moon: 1.25, io: 1.4, europa: 1.8, ganymede: 2.3, titan: 2.55 };
export function scenePosition(b: Body, days: number): V3 {
  if (!b.parent) return [0, 0, 0];
  const s = orbitState(b, days), th = Math.atan2(s.y, s.x);
  if (b.parent === 'sun') { const r = orbitRadius(s.r / AU); return [r * Math.cos(th), 0, -r * Math.sin(th)]; }
  const parent = bodyById(b.parent), p = scenePosition(parent, days), r = radiusOf(parent) + MOON_SLOT[b.id] * (parent.id === 'saturn' ? 1.15 : 0.75);
  return [p[0] + r * Math.cos(th), p[1], p[2] - r * Math.sin(th)];
}
const orbitCache = new Map<string, V3[]>();
function orbitPath(b: Body) {
  let pts = orbitCache.get(b.id);
  if (!pts) {
    pts = [];
    for (let i = 0; i <= 220; i++) {
      const E = (i / 220) * 2 * Math.PI, x = b.a * (Math.cos(E) - b.e), y = b.a * Math.sqrt(1 - b.e ** 2) * Math.sin(E), w = b.peri * DEG;
      const X = x * Math.cos(w) - y * Math.sin(w), Y = x * Math.sin(w) + y * Math.cos(w), r = orbitRadius(Math.hypot(X, Y) / AU), th = Math.atan2(Y, X);
      pts.push([r * Math.cos(th), 0, -r * Math.sin(th)]);
    }
    orbitCache.set(b.id, pts);
  }
  return pts;
}
// ------------------------------------------------ decorative background objects
const belt = (() => {
  const r = rng(7), n = 1100, items = [];
  for (let i = 0; i < n; i++) items.push({ au: 2.15 + r() * 1.05 + (r() - 0.5) * 0.2, a: r() * 6.283, y: (r() - 0.5) * 0.65, s: 0.014 + r() ** 3 * 0.075, rx: r() * 6, ry: r() * 6 });
  return items;
})();
const dust = (() => { const r = rng(31), o = []; for (let i = 0; i < 420; i++) o.push({ au: 2.1 + r() * 1.2, a: r() * 6.283, y: (r() - 0.5) * 0.5, s: 0.1 + r() * 0.18 }); return o; })();
const kuiper = (() => { const r = rng(41), o = []; for (let i = 0; i < 650; i++) o.push({ au: 36 + r() * 14 + (r() - 0.5) * 3, a: r() * 6.283, y: (r() - 0.5) * 1.6, s: 0.06 + r() ** 2 * 0.2 }); return o; })();
const comets = [{ a: 17, e: 0.9, w: 0.7, tilt: 0.35, m0: 2.2 }, { a: 11, e: 0.82, w: 3.9, tilt: -0.5, m0: 0.4 }];
const prominences = Array.from({ length: 9 }, (_, i) => { const r = rng(100 + i); return { lon: r() * 6.283, lat: (r() - 0.5) * 1.5, span: 0.2 + r() * 0.3, h: 0.5 + r() * 0.8, ph: r() * 6.28 }; });

const RING_TILT: V3 = [0.42, 0, 0.18];
const ESCAPE_IDS = ['moon', 'mars', 'earth', 'neptune', 'jupiter'];
export const universe = defineExperiment<{ days: number }>({
  id: 'universe', lab: 'universe', name: 'The Solar System', blurb: 'Fly through the planets and inspect their physical data.',
  params: [
    { key: 'orbits', label: 'Orbit paths', type: 'toggle' }, { key: 'labels', label: 'Names', type: 'toggle' }, { key: 'belt', label: 'Asteroid belt', type: 'toggle' },
  ],
  defaults: { orbits: true, labels: true, belt: true },
  view: { target: [1.2, -2.2, 0], distance: 31, yaw: 0.62, pitch: 0.33, min: 3, max: 260 },
  clock: { dt: 0.25, rate: 4, unit: 'days', format: (t) => new Date(Date.UTC(2000, 0, 1, 12) + (9830 + t) * DAY * 1000).toISOString().slice(0, 10) },
  scaleNote: 'Distances compressed (∝ r^0.55) and sizes enlarged so worlds are visible. Positions are a flat two-body approximation, not an ephemeris.',
  // 9830 days after J2000 is 30 November 2026.
  init: () => ({ days: 9830 }),
  step: (s, _p, dt) => { s.days += dt; },
  measure: (s) => {
    const e = orbitState(bodyById('earth'), s.days);
    return [{ label: 'Earth–Sun distance (model)', value: q(e.r / AU, 'AU', 4) }, { label: 'Earth orbital speed (model)', value: q(e.speed / 1000, 'km/s', 4) }, { label: 'Bodies you can inspect', value: String(BODIES.length) }];
  },
  draw: (s, p, g: Scene, c) => {
    g.point([0, 0, 0], [2.3, 2.05, 1.75]); g.sun([-0.2, 0.9, 0.3], [0.05, 0.08, 0.2]); g.ambientSky = [0.045, 0.06, 0.14]; g.ambientGround = [0.006, 0.007, 0.016]; g.bloom = 1.05;
    const sunR = radiusOf(bodyById('sun'));
    g.sphere([0, 0, 0], sunR, { color: [1, 0.55, 0.14], color2: [1, 0.86, 0.5], surface: SURF.star, emissive: 0.1 }, { id: 'sun', rot: [0, c.time * 0.05, 0], pick: sunR * 1.1 });
    // Corona: layered additive glow, a wide warm haze and a thin hot halo.
    g.sprite([0, 0, 0], [1, 0.42, 0.1], sunR * 7.5, 0.05); g.sprite([0, 0, 0], [1, 0.5, 0.18], sunR * 6, -0.3); g.sprite([0, 0, 0], [1, 0.7, 0.35], sunR * 1.8, 0.16);
    // Prominences: glowing plasma loops anchored to the surface, rotating with it and pulsing.
    for (const pr of prominences) {
      const pulse = 1 + 0.14 * Math.sin(c.time * 0.7 + pr.ph);
      for (let k = 0; k < 3; k++) {
        const pts: V3[] = [];
        for (let i = 0; i <= 26; i++) {
          const u = i / 26, lon = pr.lon + c.time * 0.05 + pr.span * (u - 0.5), lat = pr.lat + (k - 1) * 0.03 * Math.sin(Math.PI * u);
          const rad = sunR * (0.99 + pr.h * (0.5 + 0.12 * k) * pulse * Math.pow(Math.sin(Math.PI * u), 0.75));
          pts.push([rad * Math.cos(lat) * Math.cos(lon), rad * Math.sin(lat), -rad * Math.cos(lat) * Math.sin(lon)]);
        }
        g.polyline(pts, [1, 0.38, 0.08], 2.6 - k * 0.5, 0.5, true); if (k === 1) g.polyline(pts, [1, 0.78, 0.45], 1.1, 0.55, true);
      }
    }
    if (p.labels) g.label([0, sunR + 0.55, 0], 'Sun', 'world');
    for (const b of BODIES) {
      if (b.id === 'sun') continue;
      const pos = scenePosition(b, s.days), r = radiusOf(b), planet = b.parent === 'sun', sel = c.selected === b.id;
      const spin: V3 = b.id === 'uranus' ? [1.7, c.time * 0.12, 0] : [0.15, c.time * (planet ? 0.12 : 0.05), 0.08];
      const par = b.parent && !planet ? bodyById(b.parent) : null, pp = par ? scenePosition(par, s.days) : null;
      let occ: [number, number, number, number] | undefined = par && pp ? [pp[0], pp[1], pp[2], radiusOf(par)] : undefined;
      if (b.rings) { const m = compose([0, 0, 0], RING_TILT, [1, 1, 1]); occ = [m[4], m[5], m[6], -1]; }
      const rim: V3 | undefined = b.atmosphere ? [b.atmosphere[0] * 0.9, b.atmosphere[1] * 0.9, b.atmosphere[2] * 0.9] : undefined;
      g.sphere(pos, r, { color: b.color, color2: b.color2, surface: b.surface, seed: b.mass % 7, rim, occ }, { id: b.id, rot: spin, pick: r * 1.15 });
      if (b.id === 'earth') g.sphere(pos, r * 1.012, { color: [1, 1, 1], surface: SURF.clouds, opacity: 0.999, seed: b.mass % 7 }, { rot: spin });
      if (b.atmosphere) g.atmosphere(pos, r, b.atmosphere, b.id === 'earth' ? 1.15 : 0.9);
      if (b.rings) g.ring(pos, r * 2.45, { color: [0.58, 0.48, 0.34], color2: [0.97, 0.9, 0.74], surface: SURF.ring, opacity: 0.95, occ: [pos[0], pos[1], pos[2], r * 1.01] }, RING_TILT);
      if (sel) { g.circle(pos, r * (b.rings ? 2.7 : 1.7), [0.5, 0.9, 1], 1.5, 0.95); }
      if (p.orbits && planet) g.polyline(orbitPath(b), sel ? [0.5, 0.9, 1] : [0.5, 0.62, 0.92], sel ? 1.6 : 0.8, sel ? 0.75 : 0.15);
      if (p.orbits && planet) {
        const per = Math.max(30, b.period / DAY * 0.14), tr: V3[] = [];
        for (let k = 24; k >= 0; k--) tr.push(scenePosition(b, s.days - (k / 24) * per));
        g.polyline(tr, [0.65, 0.8, 1], 2, 0.5, true, true);
      }
      if (p.orbits && !planet) { const q0 = scenePosition(bodyById(b.parent!), s.days); g.circle(q0, Math.hypot(pos[0] - q0[0], pos[2] - q0[2]), [0.45, 0.55, 0.85], 0.8, 0.12, 'xz', 72); }
      if (p.labels && (planet || sel || b.id === 'moon')) g.label([pos[0], pos[1] + r + (b.rings ? 0.75 : 0.42), pos[2]], b.name, planet && (sel || !['mercury', 'venus', 'mars'].includes(b.id)) ? 'world' : 'dim');
    }
    if (p.belt) {
      const data = new Float32Array(belt.length * 6);
      belt.forEach((a, i) => {
        // Circular Keplerian angular speed: n = 2π / (a^1.5 years).
        const th = a.a + ((s.days / 365.25) * 2 * Math.PI) / Math.pow(a.au, 1.5), r = orbitRadius(a.au);
        data.set([r * Math.cos(th), a.y, -r * Math.sin(th), a.s, a.rx + c.time * 0.2, a.ry], i * 6);
      });
      const half = belt.length >> 1;
      g.instances.push({ mesh: 'rock', data: data.subarray(0, half * 6), count: half, mat: { color: [0.36, 0.3, 0.24], rough: 0.9 } });
      g.instances.push({ mesh: 'rock', data: data.subarray(half * 6), count: belt.length - half, mat: { color: [0.26, 0.255, 0.25], rough: 0.95 } });
      for (const d of dust) { const th = d.a + ((s.days / 365.25) * 2 * Math.PI) / Math.pow(d.au, 1.5), r = orbitRadius(d.au); g.sprite([r * Math.cos(th), d.y, -r * Math.sin(th)], [0.75, 0.65, 0.55], d.s, 0.1); }
    }
    for (const d of kuiper) { const th = d.a + ((s.days / 365.25) * 2 * Math.PI) / Math.pow(d.au, 1.5), r = orbitRadius(d.au); g.sprite([r * Math.cos(th), d.y, -r * Math.sin(th)], [0.6, 0.72, 0.95], d.s, 0.16); }
    for (const cm of comets) {
      // Highly eccentric Kepler orbit (planar, tilted), tail always pointing away from the Sun.
      const M = ((s.days / 365.25) * 2 * Math.PI) / Math.pow(cm.a, 1.5) + cm.m0; let E = M; for (let i = 0; i < 12; i++) E -= (E - cm.e * Math.sin(E) - M) / (1 - cm.e * Math.cos(E));
      const x = cm.a * (Math.cos(E) - cm.e), y = cm.a * Math.sqrt(1 - cm.e * cm.e) * Math.sin(E), rAU = Math.hypot(x, y), rr = orbitRadius(rAU), th = Math.atan2(y, x) + cm.w;
      const pos: V3 = [rr * Math.cos(th), rr * Math.sin(cm.tilt) * Math.sin(th), -rr * Math.cos(cm.tilt) * Math.sin(th)];
      const L = Math.hypot(...pos), dir: V3 = [pos[0] / L, pos[1] / L, pos[2] / L], len = Math.min(9, 3.2 / Math.max(rAU, 0.35) * 2.6), act = Math.min(1, 4 / Math.max(rAU, 0.5));
      const ion: V3[] = [], dst: V3[] = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14; ion.push([pos[0] + dir[0] * len * (1 - u), pos[1] + dir[1] * len * (1 - u), pos[2] + dir[2] * len * (1 - u)]); }
      for (let i = 0; i <= 14; i++) { const u = i / 14, bend = 0.16 * len * (1 - u) * (1 - u); dst.push([pos[0] + dir[0] * len * 0.8 * (1 - u) - dir[2] * bend, pos[1] + dir[1] * len * 0.8 * (1 - u), pos[2] + dir[2] * len * 0.8 * (1 - u) + dir[0] * bend]); }
      g.polyline(ion.reverse(), [0.45, 0.7, 1], 1.6, 0.7 * act, true, true); g.polyline(dst.reverse(), [1, 0.85, 0.6], 4, 0.3 * act, true, true);
      g.sprite(pos, [0.8, 0.9, 1], 0.7, 0.55 * act); g.sphere(pos, 0.07, { color: [0.35, 0.32, 0.3], rough: 0.9 });
    }
  },
  inspect: (id, s) => {
    const b = BODIES.find((x) => x.id === id);
    if (!b) return null;
    const o = orbitState(b, s.days), parent = b.parent ? bodyById(b.parent) : null;
    const links: { label: string; exp: string; params?: Params }[] = [];
    if (ESCAPE_IDS.includes(id)) { const speed = Math.round(circularVelocity(b.mass, b.radius * 1.2) * 0.8) / 1000; links.push({ label: `Launch a probe from ${b.name}`, exp: 'escape-velocity', params: { body: id, speed } }); }
    if (parent) {
      const m1 = parent.mass / M_EARTH, m2 = b.mass / M_EARTH;
      if (m1 <= 1000 && b.a <= 2e9) links.push({ label: `Measure the ${parent.name}–${b.name} force`, exp: 'gravity-explorer', params: { m1: +m1.toFixed(4), m2: +m2.toFixed(4), r: +(b.a / 1e6).toFixed(1), g: 1 } });
    }
    if (id === 'earth') links.push({ label: 'Study orbits around Earth', exp: 'orbital-mechanics' });
    if (id === 'sun') links.push({ label: 'Build your own planetary system', exp: 'solar-creator' }, { label: 'See what a black hole of 10 M☉ looks like', exp: 'black-hole' });
    const rows = [
      { label: 'Mass · reference', value: `${fmt(b.mass, 4)} kg (${fmt(b.mass / M_EARTH)} M⊕)` },
      { label: 'Mean radius · reference', value: q(b.radius / 1000, 'km', 5) },
      ...(parent ? [
        { label: `Mean distance from ${parent.name} · reference`, value: b.a > 1e10 ? q(b.a / AU, 'AU', 4) : q(b.a / 1000, 'km', 4) },
        { label: 'Orbital period · reference', value: b.period > 700 * DAY ? q(b.period / (365.25 * DAY), 'years', 4) : q(b.period / DAY, 'days', 5) },
        { label: 'Eccentricity · reference', value: fmt(b.e) },
        { label: 'Distance now · model', value: o.r > 1e10 ? q(o.r / AU, 'AU', 4) : q(o.r / 1000, 'km', 5) },
        { label: 'Orbital speed now · model', value: q(o.speed / 1000, 'km/s', 4) },
        { label: `Pull from ${parent.name} · derived`, value: q((G * parent.mass * b.mass) / o.r ** 2, 'N') },
      ] : []),
      { label: 'Surface gravity · derived', value: q(surfaceGravity(b.mass, b.radius), 'm/s²') },
      { label: 'Escape velocity · derived', value: q(escapeSpeed(b.mass, b.radius) / 1000, 'km/s') },
          ];
    return { title: b.name, subtitle: b.kind, rows, note: b.blurb, links };
  },
  equations: [
    { title: 'Kepler’s equation', tex: 'M = E - e\\sin E,\\qquad M=M_0+\\dfrac{2\\pi t}{T}', vars: [['M', 'mean anomaly', 'rad'], ['E', 'eccentric anomaly, solved by Newton iteration', 'rad'], ['e', 'eccentricity', '—']] },
    { title: 'Orbital speed (vis-viva)', tex: 'v=\\sqrt{G(M+m)\\left(\\dfrac{2}{r}-\\dfrac1a\\right)}', vars: [['a', 'semi-major axis', 'm']] },
    { title: 'Surface gravity and escape velocity', tex: 'g=\\dfrac{GM}{R^2},\\qquad v_{esc}=\\sqrt{\\dfrac{2GM}{R}}', vars: [['R', 'mean radius', 'm']] },
  ],
  assumptions: ['Masses, radii, orbit sizes and periods are rounded NASA fact-sheet values.', 'Orbits are drawn in one plane; inclinations and mutual perturbations are ignored, so positions are approximate.', 'Moon starting angles other than Earth’s Moon are illustrative.', 'Surface textures are procedural artwork, not imagery. The asteroid belt and galaxies are decorative.'],
  learn: {
    observe: 'Inner planets race around the Sun while outer ones crawl.', law: 'Kepler’s laws, explained by Newtonian gravity.',
    variables: 'Distance from the Sun sets both speed and period; planet mass barely matters.', why: 'The Sun’s pull weakens with distance, so distant planets need less speed to stay in orbit and have farther to travel.',
    world: 'These relationships time spacecraft launch windows between planets.',
  },
  whatIfs: [],
});
