import { defineExperiment, Params } from '../../../engine/simulation/types';
import { NSystem, createSystem, makeBody, stepSystem, diagnostics, NBody } from '../physics/nbody';
import { elements } from '../physics/twobody';
import { G_AU, EARTHS_PER_SUN, AU, YEAR } from '../../../data/constants';
import { star, PALETTE, PLANET_MATS, pushTrail } from './shared';
import { SURF } from '../../../engine/renderer/scene';
import { fmt, q } from '../../../utils/format';
import { V3, clamp } from '../../../engine/math/vec';

export interface PlanetSpec { id: string; name: string; mass: number; a: number; vf: number; retro: boolean; style: number }
export interface SolarState { sys: NSystem; trails: Map<string, V3[]>; specs: Map<string, string>; e0: number; edited: boolean }
const SCALE = 4;
export function seedPlanet(sp: PlanetSpec, starBody: NBody, index: number): NBody {
  const mass = sp.mass / EARTHS_PER_SUN, a = clamp(sp.a, 0.15, 12), phi = index * 2.39996;
  const v = sp.vf * Math.sqrt((G_AU * (starBody.m + mass)) / a) * (sp.retro ? -1 : 1);
  return makeBody({ id: sp.id, m: mass, x: starBody.x + a * Math.cos(phi), y: starBody.y + a * Math.sin(phi), vx: starBody.vx - v * Math.sin(phi), vy: starBody.vy + v * Math.cos(phi), r: 0.012 * Math.cbrt(Math.max(sp.mass, 0.05) / 1) });
}
function build(p: Params): SolarState {
  const s = makeBody({ id: 'star', m: p.star, r: 0.07 * Math.cbrt(p.star) });
  const planets = (p.planets as PlanetSpec[]).map((sp, i) => seedPlanet(sp, s, i));
  // Move to the barycentric frame so the system does not drift.
  const M = planets.reduce((m, b) => m + b.m, s.m);
  const px = planets.reduce((t, b) => t + b.m * b.vx, 0) / M, py = planets.reduce((t, b) => t + b.m * b.vy, 0) / M;
  for (const b of [s, ...planets]) { b.vx -= px; b.vy -= py; }
  const sys = createSystem([s, ...planets], { softening: 0.002 });
  return { sys, trails: new Map(), specs: new Map((p.planets as PlanetSpec[]).map((x) => [x.id, JSON.stringify(x)])), e0: diagnostics(sys).energy, edited: false };
}
export function planetStatus(s: SolarState, id: string) {
  const b = s.sys.bodies.find((x) => x.id === id)!, st = s.sys.bodies[0];
  if (!b || !b.alive) return null;
  const el = elements(b.x - st.x, b.y - st.y, b.vx - st.vx, b.vy - st.vy, G_AU * (st.m + b.m));
  const r = Math.hypot(b.x - st.x, b.y - st.y), v = Math.hypot(b.vx - st.vx, b.vy - st.vy);
  return { b, el, r, v, bound: el.energy < 0 };
}
const kms = (auPerYear: number) => (auPerYear * AU) / YEAR / 1000;
const NAMES = ['Auren', 'Bryn', 'Cato', 'Dione', 'Eris Nova', 'Fenn', 'Gale', 'Hyde', 'Ilex', 'Juno Minor'];
let serial = 100;
export const solar = defineExperiment<SolarState>({
  id: 'solar-creator', lab: 'gravity', name: 'Solar System Creator', blurb: 'Design a planetary system and let mutual gravity decide what survives.',
  params: [
    { key: 'star', label: 'Central star mass', type: 'range', unit: 'M☉', min: 0.1, max: 5, step: 0.05, hint: 'Changes apply to the running system.' },
    { key: 'planets', label: 'Planets', type: 'list', itemName: 'planet', maxItems: 10,
      fields: [{ key: 'mass', label: 'Mass', unit: 'M⊕', min: 0.1, max: 3000, step: 0.1 }, { key: 'a', label: 'Starting distance', unit: 'AU', min: 0.2, max: 8, step: 0.05 }, { key: 'vf', label: 'Initial speed', unit: '× circular', min: 0, max: 1.6, step: 0.01 }, { key: 'retro', label: 'Reverse direction', unit: '', min: 0, max: 1, step: 1, type: 'toggle' }],
      adders: [{ label: 'Add planet', make: (p) => { const n = serial++; const far = Math.max(0.5, ...(p.planets as PlanetSpec[]).map((x) => x.a)); return { id: 'p' + n, name: NAMES[n % NAMES.length], mass: 1, a: Math.min(8, Math.round((far + 0.6) * 20) / 20), vf: 1, retro: false, style: n % PLANET_MATS.length }; } }] },
    { key: 'trails', label: 'Orbital trails', type: 'toggle' }, { key: 'labels', label: 'Planet labels', type: 'toggle' },
  ],
  defaults: { star: 1, trails: true, labels: true, planets: [
    { id: 'p1', name: 'Vesta Prime', mass: 0.8, a: 0.7, vf: 1, retro: false, style: 4 },
    { id: 'p2', name: 'Thalassa', mass: 1.2, a: 1.3, vf: 1.05, retro: false, style: 0 },
    { id: 'p3', name: 'Boreas', mass: 220, a: 3.1, vf: 1, retro: false, style: 2 }] },
  view: { target: [0, 0, 0], distance: 27, yaw: 0.35, pitch: 0.72 },
  clock: { dt: 0.001, rate: 0.25, unit: 'yr', format: (t) => `${t.toFixed(2)} yr` },
  scaleNote: '1 AU = 4 scene units. Star and planet sizes are greatly enlarged. Motion is integrated in AU, years and solar masses.',
  init: build,
  update: (s, p) => {
    const st = s.sys.bodies[0];
    if (Math.abs(st.m - p.star) > 1e-9) { st.m = p.star; st.r = 0.07 * Math.cbrt(p.star); }
    const wanted = p.planets as PlanetSpec[];
    s.sys.bodies = s.sys.bodies.filter((b) => b.id === 'star' || wanted.some((w) => w.id === b.id));
    wanted.forEach((w, i) => {
      const key = JSON.stringify(w);
      if (s.specs.get(w.id) === key) return;
      const prev = s.specs.get(w.id), old = s.sys.bodies.find((b) => b.id === w.id);
      const fresh = seedPlanet(w, st, i);
      const o = prev ? (JSON.parse(prev) as PlanetSpec) : null;
      // A mass-only edit keeps the planet where it is; anything else re-seeds its initial conditions.
      if (o && old && o.a === w.a && o.vf === w.vf && o.retro === w.retro) { old.m = fresh.m; old.r = fresh.r; }
      else { if (old) s.sys.bodies.splice(s.sys.bodies.indexOf(old), 1, fresh); else s.sys.bodies.push(fresh); s.trails.delete(w.id); }
      s.specs.set(w.id, key);
    });
    s.sys.unstable = false; s.e0 = diagnostics(s.sys).energy; s.edited = true;
  },
  step: (s, _p, dt) => {
    stepSystem(s.sys, dt);
    for (const b of s.sys.bodies) if (b.alive && b.id !== 'star') {
      let t = s.trails.get(b.id); if (!t) s.trails.set(b.id, (t = []));
      pushTrail(t, [b.x * SCALE, 0, -b.y * SCALE], 520, 0.09);
    }
  },
  measure: (s, p, t) => {
    const d = diagnostics(s.sys), list = (p.planets as PlanetSpec[]).map((w) => ({ w, st: planetStatus(s, w.id) }));
    return [
      { label: 'Elapsed time', value: q(t, 'yr') }, { label: 'Bodies remaining', value: String(d.count), raw: d.count },
      { label: 'Bound planets', value: String(list.filter((x) => x.st?.bound).length), raw: list.filter((x) => x.st?.bound).length },
      { label: 'Collisions (merged)', value: String(s.sys.merges), tone: s.sys.merges ? 'warn' : undefined },
      { label: 'Energy drift since last edit', value: q(Math.abs((d.energy - s.e0) / (s.e0 || 1)) * 100, '%', 2), tone: s.sys.merges ? 'warn' : undefined },
      ...list.map(({ w, st }) => ({ label: w.name, value: st ? `${st.r.toFixed(2)} AU · ${kms(st.v).toFixed(1)} km/s${st.bound ? '' : ' · escaping'}` : 'merged', raw: st?.r, tone: st ? (st.bound ? undefined : ('warn' as const)) : ('bad' as const) })),
      ...(s.sys.unstable ? [{ label: 'Status', value: 'Integration halted: values left the safe range. Reset to continue.', tone: 'bad' as const }] : []),
    ];
  },
  draw: (s, p, g, c) => {
    const st = s.sys.bodies[0], sp: V3 = [st.x * SCALE, 0, -st.y * SCALE];
    g.point(sp, [2.6 * Math.min(1.5, p.star), 2.35 * Math.min(1.5, p.star), 2]); g.sun([0, 1, 0.3], [0.12, 0.16, 0.3]);
    star(g, sp, 0.6 * Math.cbrt(st.m), c.time, { id: 'star' }, st.m < 0.6 ? 1 : 0);
    if (p.labels) g.label([sp[0], 0.6 * Math.cbrt(st.m) + 0.45, sp[2]], `Star · ${fmt(st.m)} M☉`, 'name');
    for (let r = 1; r <= 8; r++) g.circle(sp, r * SCALE, [0.25, 0.4, 0.8], 1, r === 1 ? 0.28 : 0.09);
    g.label([sp[0] + SCALE, 0, sp[2]], '1 AU', 'dim');
    (p.planets as PlanetSpec[]).forEach((w, i) => {
      const b = s.sys.bodies.find((x) => x.id === w.id);
      if (!b || !b.alive) return;
      const pos: V3 = [b.x * SCALE, 0, -b.y * SCALE], r = clamp(0.2 * Math.pow(w.mass, 0.2), 0.14, 0.62), col = PALETTE[i % PALETTE.length];
      g.sphere(pos, r, { ...PLANET_MATS[w.style % PLANET_MATS.length], seed: i + 2 }, { id: w.id, rot: [0.2, c.time * 0.4, 0] });
      if (w.style === 2) g.ring(pos, r * 2.1, { color: [0.6, 0.5, 0.35], color2: [0.9, 0.82, 0.65], surface: SURF.ring, opacity: 0.8 }, [0.35, 0, 0.1]);
      if (c.selected === w.id) { g.circle(pos, r * 1.8, col, 1.5, 0.9); const el = planetStatus(s, w.id)!; g.arrow(pos, [pos[0] + (b.vx - st.vx) * 0.25, 0, pos[2] - (b.vy - st.vy) * 0.25], [0.35, 0.9, 1], 0.035, `v ${kms(el.v).toFixed(1)} km/s`); }
      if (p.trails) g.polyline(s.trails.get(w.id) ?? [], col, 1.7, 0.85, true, true);
      if (p.labels) g.label([pos[0], r + 0.35, pos[2]], w.name, 'name');
    });
  },
  inspect: (id, s, p) => {
    if (id === 'star') { const st = s.sys.bodies[0]; return { title: 'Central star', rows: [{ label: 'Mass', value: q(st.m, 'M☉') }, { label: 'Speed (recoil about barycentre)', value: q(kms(Math.hypot(st.vx, st.vy)) * 1000, 'm/s') }], note: 'The star is a moving body too: planets pull it around the common centre of mass.' }; }
    const w = (p.planets as PlanetSpec[]).find((x) => x.id === id), st = w && planetStatus(s, id);
    if (!w) return null;
    if (!st) return { title: w.name, rows: [{ label: 'State', value: 'Merged in a collision' }] };
    return { title: w.name, subtitle: st.bound ? 'Bound orbit' : 'Unbound: escaping', rows: [
      { label: 'Mass', value: q(w.mass, 'M⊕') }, { label: 'Distance from star', value: q(st.r, 'AU') }, { label: 'Speed', value: q(kms(st.v), 'km/s') },
      { label: 'Eccentricity (osculating)', value: fmt(st.el.e) }, { label: 'Semi-major axis', value: st.bound ? q(st.el.a, 'AU') : '—' },
      { label: 'Orbital period', value: st.bound ? q(st.el.period, 'yr') : '—' }, { label: 'Perihelion / aphelion', value: st.bound ? `${fmt(st.el.rp)} / ${fmt(st.el.ra)} AU` : '—' },
    ], note: 'Press F or double-click the planet to follow it with the camera.' };
  },
  equations: [
    { title: 'Mutual gravitational acceleration', tex: '\\mathbf a_i = \\sum_{j\\ne i} G\\,m_j\\,\\dfrac{\\mathbf r_j-\\mathbf r_i}{\\left(|\\mathbf r_j-\\mathbf r_i|^2+\\varepsilon^2\\right)^{3/2}}', vars: [['G', '4π² in these units', 'AU³ M☉⁻¹ yr⁻²'], ['m_j', 'mass of the other body', 'M☉'], ['\\mathbf r', 'position', 'AU'], ['\\varepsilon', 'softening length, 0.002', 'AU']] },
    { title: 'Velocity-Verlet integration', tex: '\\mathbf r_{n+1}=\\mathbf r_n+\\mathbf v_n h+\\tfrac12\\mathbf a_n h^2,\\quad \\mathbf v_{n+1}=\\mathbf v_n+\\tfrac12(\\mathbf a_n+\\mathbf a_{n+1})h', vars: [['h', 'timestep, 0.001 yr or smaller during close approaches', 'yr']] },
    { title: 'Circular speed (used to set initial speed)', tex: 'v_{\\text{circ}}=\\sqrt{\\dfrac{G(M+m)}{r}}', vars: [['v', 'relative speed', 'AU/yr']] },
  ],
  assumptions: ['All bodies move in one plane.', 'Point-mass Newtonian gravity with a very small softening length.', 'Colliding bodies merge, conserving mass and momentum; no fragmentation.', 'Planet radii used for collisions are about ten times real size so impacts can occur in short runs.', 'Editing a planet’s distance or speed restarts that planet from its new initial conditions.'],
  learn: {
    observe: 'Planets tracing ellipses around a star that itself wobbles, with every body pulling on every other.',
    law: 'Newton’s second law with gravitational forces summed over all pairs; Kepler’s laws emerge from it.',
    variables: 'Star mass and distance set the orbital speed. An initial speed of 1× circular gives a near-circle; above about 1.41× the planet escapes. Heavy planets perturb their neighbours.',
    why: 'A planet keeps falling toward the star but moves sideways fast enough to keep missing it. Change that balance and the ellipse stretches, or breaks open.',
    world: 'Neptune was predicted from its pull on Uranus. Astronomers detect exoplanets from the same stellar wobble you can see in the inspector.',
  },
  whatIfs: [
    { label: 'What if the star doubled in mass?', note: 'Orbits tighten and speed up.', apply: (p) => ({ star: Math.min(5, p.star * 2) }) },
    { label: 'What if the star lost half its mass?', note: 'Circular orbits become wide or unbound.', apply: (p) => ({ star: Math.max(0.1, p.star * 0.5) }) },
    { label: 'What if the outer planet were 10× heavier?', note: 'Watch it perturb the inner worlds.', apply: (p) => ({ planets: (p.planets as PlanetSpec[]).map((x, i, a) => (i === a.length - 1 ? { ...x, mass: Math.min(3000, x.mass * 10) } : x)) }) },
    { label: 'What if the inner planet orbited backwards?', note: 'Same size of orbit, opposite direction.', apply: (p) => ({ planets: (p.planets as PlanetSpec[]).map((x, i) => (i === 0 ? { ...x, retro: !x.retro } : x)) }) },
  ],
  challenge: { title: 'A stable family of four', prompt: 'Keep at least four planets bound, with no collisions, for 10 simulated years.',
    check: (s, p, t) => {
      const n = (p.planets as PlanetSpec[]).filter((w) => { const st = planetStatus(s, w.id); return st && st.bound && st.el.ra < 15; }).length;
      return { pass: n >= 4 && n === p.planets.length && s.sys.merges === 0 && t >= 10, status: `${n} bound planet(s), ${s.sys.merges} collision(s), ${Math.min(t, 10).toFixed(1)} / 10 yr` };
    } },
});
