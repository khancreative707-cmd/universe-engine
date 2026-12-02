import { defineExperiment, Params } from '../../../engine/simulation/types';
import { launchOutcome, verletStep, central, elements, Outcome } from '../physics/twobody';
import { escapeVelocity, circularVelocity } from '../physics/newton';
import { bodyById } from '../../../data/celestial';
import { G } from '../../../data/constants';
import { fmt, q } from '../../../utils/format';
import { V3, DEG, clamp } from '../../../engine/math/vec';
import { pushTrail } from './shared';

export function launchSetup(p: Params) {
  const b = bodyById(p.body), M = b.mass * p.massX, R = b.radius * p.radiusX, mu = G * M, r0 = R * (1 + p.alt), v = p.speed * 1000, ang = p.angle * DEG;
  return { b, M, R, mu, r0, v, ang, vesc: escapeVelocity(M, r0), vsurf: escapeVelocity(M, R), vcirc: circularVelocity(M, r0), outcome: launchOutcome(mu, R, r0, v, ang), el: elements(0, r0, v * Math.cos(ang), v * Math.sin(ang), mu), T: 2 * Math.PI * Math.sqrt(R ** 3 / mu) };
}
interface Flight { x: number; y: number; vx: number; vy: number }
interface State { f: Flight; launched: boolean; impact: boolean; away: boolean; trail: V3[]; preview: V3[]; maxR: number }
const SC = 2;
const flight = (k: ReturnType<typeof launchSetup>): Flight => ({ x: 0, y: k.r0, vx: k.v * Math.cos(k.ang), vy: k.v * Math.sin(k.ang) });
const toWorld = (f: Flight, R: number): V3 => [(f.x / R) * SC, (f.y / R) * SC, 0];
function predict(p: Params) {
  const k = launchSetup(p), f = flight(k), pts: V3[] = [toWorld(f, k.R)];
  const base = k.T / 700;
  for (let i = 0; i < 9000; i++) {
    const r = Math.hypot(f.x, f.y);
    verletStep(f, base * clamp((r / k.R) ** 1.5, 0.35, 12), central(k.mu));
    const rr = Math.hypot(f.x, f.y);
    pushTrail(pts, toWorld(f, k.R), 4000, 0.08);
    if (rr < k.R || rr > 14 * k.R) break;
    if (i > 100 && Math.abs(f.x) < 0.02 * k.R && f.y > 0 && k.outcome === 'orbit' && Math.abs(rr - k.r0) < 0.05 * k.r0) { pts.push(toWorld(f, k.R)); break; }
  }
  return pts;
}
const TEXT: Record<Outcome, string> = { returns: 'Returns and strikes the surface', orbit: 'Enters a bound orbit', escapes: 'Escapes' };
export const escape = defineExperiment<State>({
  id: 'escape-velocity', lab: 'gravity', name: 'Escape Velocity', blurb: 'Launch a probe and find the line between falling back, orbiting and escaping.', startPaused: true,
  params: [
    { key: 'body', label: 'World', type: 'select', reset: true, expand: (v) => ({ massX: 1, radiusX: 1, speed: Math.round(circularVelocity(bodyById(v).mass, bodyById(v).radius * 1.2) * 0.8) / 1000 }), options: ['moon', 'mars', 'earth', 'neptune', 'jupiter'].map((id) => ({ value: id, label: bodyById(id).name })) },
    { key: 'massX', label: 'Mass', type: 'range', unit: '× real', min: 0.25, max: 4, step: 0.05, reset: true },
    { key: 'radiusX', label: 'Radius', type: 'range', unit: '× real', min: 0.5, max: 2, step: 0.05, reset: true },
    { key: 'alt', label: 'Launch altitude', type: 'range', unit: '× radius', min: 0, max: 2, step: 0.01, reset: true },
    { key: 'speed', label: 'Launch speed', type: 'range', unit: 'km/s', min: 0, max: 90, step: 0.001, reset: true },
    { key: 'angle', label: 'Angle above horizontal', type: 'range', unit: '°', min: 0, max: 90, step: 1, reset: true },
    { key: 'preview', label: 'Show predicted path', type: 'toggle' },
  ],
  defaults: { body: 'earth', massX: 1, radiusX: 1, alt: 0.2, speed: 5.8, angle: 0, preview: true },
  view: { target: [0.5, 0.8, 0], distance: 15, yaw: 0, pitch: 0.12, max: 70 },
  clock: { dt: (p) => launchSetup(p).T / 1500, rate: (p) => launchSetup(p).T / 6, unit: 's', format: (t) => (t > 7200 ? `${(t / 3600).toFixed(2)} h` : `${t.toFixed(0)} s`) },
  scaleNote: 'Distances are drawn in units of the body’s radius (R = 2 scene units), so every world looks the same size. Physics runs in SI units.',
  actions: [{ id: 'launch', label: 'Launch probe', primary: true, run: (s) => { if (s.launched) return; s.launched = true; } }],
  init: (p) => ({ f: flight(launchSetup(p)), launched: false, impact: false, away: false, trail: [], preview: predict(p), maxR: launchSetup(p).r0 }),
  step: (s, p, dt) => {
    if (!s.launched || s.impact || s.away) return;
    const k = launchSetup(p), r = Math.hypot(s.f.x, s.f.y);
    // Larger steps far from the body, where the acceleration changes slowly.
    verletStep(s.f, dt * clamp((r / k.R) ** 1.5, 0.2, 6), central(k.mu));
    const rr = Math.hypot(s.f.x, s.f.y); s.maxR = Math.max(s.maxR, rr);
    if (rr <= k.R) { const t = k.R / rr; s.f.x *= t; s.f.y *= t; s.impact = true; }
    if (rr > 40 * k.R) s.away = true;
    pushTrail(s.trail, toWorld(s.f, k.R), 2500, 0.05);
  },
  measure: (s, p) => {
    const k = launchSetup(p), r = Math.hypot(s.f.x, s.f.y), v = Math.hypot(s.f.vx, s.f.vy), moving = s.launched && !s.impact;
    return [
      { label: 'Predicted outcome', value: TEXT[k.outcome], tone: k.outcome === 'escapes' ? 'good' : k.outcome === 'orbit' ? undefined : 'warn' },
      { label: 'Status', value: !s.launched ? 'On the launch point' : s.impact ? 'Impacted the surface' : s.away ? 'Beyond 40 radii and still receding' : 'In flight' },
      { label: 'Escape velocity at launch point', value: q(k.vesc / 1000, 'km/s', 4), raw: k.vesc },
      { label: 'Launch speed ÷ escape velocity', value: fmt(k.v / k.vesc, 4), raw: k.v / k.vesc },
      { label: 'Escape velocity at surface', value: q(k.vsurf / 1000, 'km/s', 4), raw: k.vsurf },
      { label: 'Circular orbit speed here', value: q(k.vcirc / 1000, 'km/s', 4), raw: k.vcirc },
      { label: 'Specific orbital energy', value: q(k.el.energy / 1e6, 'MJ/kg', 4), raw: k.el.energy },
      { label: 'Current altitude', value: q((r - k.R) / 1000, 'km', 4), raw: r - k.R },
      { label: 'Current speed', value: q(s.impact || moving || !s.launched ? v / 1000 : 0, 'km/s', 4), raw: v },
      { label: 'Highest point reached', value: q((s.maxR - k.R) / 1000, 'km', 4) },
      ...(k.outcome === 'orbit' ? [{ label: 'Orbit low / high altitude', value: `${fmt((k.el.rp - k.R) / 1000)} / ${fmt((k.el.ra - k.R) / 1000)} km` }] : []),
    ];
  },
  draw: (s, p, g, c) => {
    const k = launchSetup(p), b = k.b;
    g.sun([-0.6, 0.35, 0.7], [2.2, 2.1, 1.95]); g.sun([0.7, -0.3, -0.4], [0.2, 0.3, 0.75]);
    g.sphere([0, 0, 0], SC, { color: b.color, color2: b.color2, surface: b.surface, seed: 2 }, { id: 'world', rot: [0.25, c.time * 0.015, 0.1] });
    if (b.atmosphere) g.atmosphere([0, 0, 0], SC, b.atmosphere, 0.9);
    g.label([0, -SC - 0.45, 0], `${b.name} × ${fmt(p.massX)} mass, × ${fmt(p.radiusX)} radius`, 'name');
    const start: V3 = [0, (k.r0 / k.R) * SC, 0], pos = toWorld(s.f, k.R);
    g.circle([0, 0, 0], (k.r0 / k.R) * SC, [0.35, 0.55, 1], 1, 0.22, 'xy');
    const col: V3 = k.outcome === 'escapes' ? [0.4, 1, 0.75] : k.outcome === 'orbit' ? [0.45, 0.75, 1] : [1, 0.6, 0.3];
    if (p.preview) for (let i = 1; i < s.preview.length; i += 2) g.line(s.preview[i - 1], s.preview[i], col, 1.3, 0.55);
    g.polyline(s.trail, col, 2.6, 0.95, true);
    g.line([0, SC, 0], start, [0.5, 0.65, 0.9], 1.2, 0.7);
    g.sphere(pos, 0.12, { color: [0.85, 0.88, 0.95], metal: 0.8, rough: 0.3, emissive: 0.15 }, { id: 'probe', pick: 0.4 });
    g.sprite(pos, col, 0.45, 0.8);
    const v = Math.hypot(s.f.vx, s.f.vy);
    if (!s.impact && v > 0) { const L = clamp((v / k.vesc) * 2.2, 0.2, 5); g.arrow(pos, [pos[0] + (s.f.vx / v) * L, pos[1] + (s.f.vy / v) * L, 0], [0.35, 0.9, 1], 0.03, `v ${fmt(v / 1000)} km/s`); }
    if (s.impact) g.sprite(pos, [1, 0.5, 0.15], 1.1, 0.8);
  },
  inspect: (id, s, p) => {
    const k = launchSetup(p);
    if (id === 'world') return { title: k.b.name, subtitle: 'Reference values × your multipliers', rows: [{ label: 'Mass', value: q(k.M, 'kg', 4) }, { label: 'Radius', value: q(k.R / 1000, 'km', 4) }, { label: 'Surface gravity', value: q(k.mu / k.R ** 2, 'm/s²') }, { label: 'Real mass / radius', value: `${fmt(k.b.mass)} kg / ${fmt(k.b.radius / 1000, 4)} km` }] };
    const r = Math.hypot(s.f.x, s.f.y), v = Math.hypot(s.f.vx, s.f.vy);
    return { title: 'Probe', rows: [{ label: 'Distance from centre', value: q(r / 1000, 'km', 4) }, { label: 'Speed', value: q(v / 1000, 'km/s', 4) }, { label: 'Local escape velocity', value: q(escapeVelocity(k.M, r) / 1000, 'km/s', 4) }, { label: 'Gravitational acceleration', value: q(k.mu / r ** 2, 'm/s²') }] };
  },
  chart: (s, p) => {
    const k = launchSetup(p), esc: [number, number][] = [], circ: [number, number][] = [];
    for (let x = 1; x <= 4.001; x += 0.05) { esc.push([x, escapeVelocity(k.M, k.R * x) / 1000]); circ.push([x, circularVelocity(k.M, k.R * x) / 1000]); }
    const r = Math.hypot(s.f.x, s.f.y) / k.R;
    return { title: 'Speed needed against distance', x: 'distance (radii)', y: 'km/s', series: [{ name: 'escape', pts: esc }, { name: 'circular', pts: circ, dashed: true }], marker: r <= 4 ? [r, Math.hypot(s.f.vx, s.f.vy) / 1000] : undefined };
  },
  equations: [
    { title: 'Escape velocity', tex: 'v_{\\text{esc}}=\\sqrt{\\dfrac{2GM}{r}}', vars: [['v_{\\text{esc}}', 'minimum speed to coast away forever', 'm/s'], ['M', 'mass of the world', 'kg'], ['r', 'distance from its centre at launch', 'm']] },
    { title: 'Specific orbital energy decides the outcome', tex: '\\varepsilon=\\tfrac12 v^2-\\dfrac{GM}{r}\\quad\\begin{cases}\\varepsilon<0 & \\text{bound}\\\\ \\varepsilon\\ge 0 & \\text{escapes}\\end{cases}', vars: [['\\varepsilon', 'energy per kilogram', 'J/kg']] },
  ],
  assumptions: ['A single, non-rotating spherical body; no other gravity sources.', 'No atmosphere, drag or thrust after launch.', 'One instantaneous launch impulse.', 'A bound path launched from the surface itself always returns to it; stable orbits need a launch from above the surface.'],
  learn: {
    observe: 'A single push either brings the probe back, puts it into a closed orbit, or sends it away for good.',
    law: 'Conservation of energy: kinetic energy against gravitational potential energy −GMm/r.',
    variables: 'Escape velocity rises with mass and falls with starting distance. It does not depend on the probe’s mass or, for escape, on the launch angle (if the path misses the surface).',
    why: 'Climbing out of the gravity well costs a fixed energy per kilogram. If the launch kinetic energy covers that cost, the speed never reaches zero.',
    world: 'Earth’s surface value is about 11.2 km/s. The Moon’s 2.4 km/s is why lunar ascent stages could be so small, and why the Moon holds no real atmosphere.',
  },
  whatIfs: [
    { label: 'What if the world’s mass doubled?', note: 'Escape velocity rises by √2.', apply: (p) => ({ massX: Math.min(4, p.massX * 2) }) },
    { label: 'What if it were squeezed to half the radius?', note: 'Same mass, deeper well near the surface.', apply: (p) => ({ radiusX: Math.max(0.5, p.radiusX * 0.5) }) },
    { label: 'What if you launched exactly at escape velocity?', note: 'The boundary case: a parabola.', apply: (p) => ({ speed: Math.ceil(launchSetup(p).vesc) / 1000 }) },
    { label: 'What if you launched at circular speed?', note: 'A circular orbit when fired horizontally.', apply: (p) => ({ speed: Math.round(launchSetup(p).vcirc) / 1000, angle: 0 }) },
  ],
  challenge: { title: 'Just enough to leave', prompt: 'Launch with a speed between 100 % and 101 % of the escape velocity at your launch point.',
    check: (s, p) => { const k = launchSetup(p), x = k.v / k.vesc; return { pass: s.launched && k.outcome === 'escapes' && x >= 1 && x <= 1.01, status: `v / v_esc = ${x.toFixed(4)}${s.launched ? '' : ' (press Launch to test it)'}` }; } },
});
