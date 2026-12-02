import { defineExperiment, Params } from '../../../engine/simulation/types';
import { elements, verletStep } from '../physics/twobody';
import { G, M_EARTH, R_EARTH, M_MOON, EARTH_MOON_DISTANCE } from '../../../data/constants';
import { SURF } from '../../../engine/renderer/scene';
import { fmt, q } from '../../../utils/format';
import { V3, DEG, clamp } from '../../../engine/math/vec';
import { pushTrail } from './shared';

const MU = G * M_EARTH, SC = 1.6 / R_EARTH;
export function initial(p: Params) {
  const r = R_EARTH + p.alt * 1000, vc = Math.sqrt(MU / r), v = vc * p.speed, fp = p.angle * DEG;
  const s = { x: r, y: 0, vx: v * Math.sin(fp), vy: v * Math.cos(fp) };
  return { s, r, vc, v, el: elements(s.x, s.y, s.vx, s.vy, MU), Tc: 2 * Math.PI * Math.sqrt(r ** 3 / MU) };
}
/** Perturbing Moon on a prescribed circular orbit (restricted three-body problem). */
export function moonAt(t: number): [number, number] {
  const w = Math.sqrt((G * (M_EARTH + M_MOON)) / EARTH_MOON_DISTANCE ** 3), a = 2.2 + w * t;
  return [EARTH_MOON_DISTANCE * Math.cos(a), EARTH_MOON_DISTANCE * Math.sin(a)];
}
export const orbitAccel = (moonX: number) => (x: number, y: number, t: number): [number, number] => {
  const r = Math.hypot(x, y); let ax = (-MU * x) / r ** 3, ay = (-MU * y) / r ** 3;
  if (moonX > 0) {
    const [mx, my] = moonAt(t), dx = mx - x, dy = my - y, d = Math.max(Math.hypot(dx, dy), 5e6), dm = EARTH_MOON_DISTANCE, gm = G * M_MOON * moonX;
    ax += gm * (dx / d ** 3 - mx / dm ** 3); ay += gm * (dy / d ** 3 - my / dm ** 3); // direct minus indirect term
  }
  return [ax, ay];
};
interface State { s: { x: number; y: number; vx: number; vy: number }; t: number; trail: V3[]; angle: number; measured: number; orbits: number; crashed: boolean; sweeps: { pts: [number, number][]; area: number }[]; sweepT: number; next: number; areaNow: number; pts: [number, number][] }
const world = (x: number, y: number): V3 => [x * SC, 0, -y * SC];
export const orbit = defineExperiment<State>({
  id: 'orbital-mechanics', lab: 'gravity', name: 'Orbital Mechanics', blurb: 'Shape circular, elliptical and open orbits and check Kepler’s laws.',
  params: [
    { key: 'alt', label: 'Starting altitude', type: 'range', unit: 'km', min: 200, max: 36000, step: 10, reset: true },
    { key: 'speed', label: 'Starting speed', type: 'range', unit: '× circular', min: 0.2, max: 1.6, step: 0.001, reset: true },
    { key: 'angle', label: 'Flight-path angle', type: 'range', unit: '°', min: -60, max: 60, step: 0.5, reset: true, hint: 'Direction of the starting velocity above the local horizontal.' },
    { key: 'moon', label: 'Perturbing Moon', type: 'range', unit: '× lunar mass', min: 0, max: 80, step: 0.5, reset: true, hint: '0 gives the pure two-body problem. Large values destabilise high orbits.' },
    { key: 'vectors', label: 'Velocity & acceleration vectors', type: 'toggle' }, { key: 'trails', label: 'Trail', type: 'toggle' }, { key: 'sweep', label: 'Equal-time area sweeps', type: 'toggle' }, { key: 'predicted', label: 'Two-body ellipse', type: 'toggle' },
  ],
  defaults: { alt: 5000, speed: 1.2, angle: 0, moon: 0, vectors: true, trails: true, sweep: true, predicted: true },
  view: (p) => {
    const k = initial(p), bound = Number.isFinite(k.el.ra), reach = Math.max(bound ? k.el.ra : k.r * 5, k.r) * SC;
    const off = bound ? -0.5 * (k.el.ra - k.el.rp) * SC : 0; // ellipse centre, opposite periapsis
    return { target: [off * Math.cos(k.el.argp), 0, -off * Math.sin(k.el.argp)], distance: clamp(reach * 2.5, 9, 60), yaw: 0, pitch: 1.0, min: 4, max: 400 };
  },
  clock: { dt: (p) => initial(p).Tc / 3000, rate: (p) => initial(p).Tc / 7, unit: 's', format: (t) => (t > 7200 ? `${(t / 3600).toFixed(2)} h` : `${(t / 60).toFixed(1)} min`) },
  scaleNote: 'Earth and distances share one scale (Earth radius = 1.6 units); the probe and Moon markers are enlarged. Calculations use metres and seconds.',
  init: (p) => { const k = initial(p), s = { ...k.s }; return { s, t: 0, trail: [world(s.x, s.y)], angle: 0, measured: 0, orbits: 0, crashed: false, sweeps: [], sweepT: 0, next: 0, areaNow: 0, pts: [[s.x, s.y]] }; },
  step: (st, p, dt) => {
    if (st.crashed) return;
    const k = initial(p), s = st.s, px = s.x, py = s.y, r0 = Math.hypot(px, py);
    // Subdivide near periapsis, where the path curves sharply.
    const n = Math.min(40, Math.max(1, Math.ceil((k.r / r0) ** 1.5 * 1.5))), h = dt / n;
    for (let i = 0; i < n; i++) {
      const ax = s.x, ay = s.y;
      verletStep(s, h, orbitAccel(p.moon), st.t + i * h);
      st.angle += Math.atan2(ax * s.y - ay * s.x, ax * s.x + ay * s.y);
      st.areaNow += Math.abs(ax * s.y - ay * s.x) / 2;
      if (Math.hypot(s.x, s.y) < R_EARTH) { st.crashed = true; break; }
    }
    st.t += dt; st.sweepT += dt;
    if (Math.abs(st.angle) >= 2 * Math.PI * (st.orbits + 1)) { st.orbits++; if (st.orbits === 1) st.measured = st.t - (dt * (Math.abs(st.angle) - 2 * Math.PI)) / Math.max(1e-12, Math.abs(Math.atan2(px * s.y - py * s.x, px * s.x + py * s.y))); }
    const slice = (Number.isFinite(k.el.period) ? k.el.period : k.Tc * 3) / 12;
    if (Math.hypot(s.x - st.pts[st.pts.length - 1][0], s.y - st.pts[st.pts.length - 1][1]) > R_EARTH * 0.08) st.pts.push([s.x, s.y]);
    if (st.sweepT >= slice - dt * 0.5) { st.pts.push([s.x, s.y]); st.sweeps.push({ pts: st.pts, area: st.areaNow }); if (st.sweeps.length > 12) st.sweeps.shift(); st.pts = [[s.x, s.y]]; st.sweepT = 0; st.areaNow = 0; }
    if (Math.hypot(s.x, s.y) < 150 * R_EARTH) pushTrail(st.trail, world(s.x, s.y), 1600, 0.06);
  },
  measure: (st, p) => {
    const s = st.s, el = elements(s.x, s.y, s.vx, s.vy, MU), r = Math.hypot(s.x, s.y), v = Math.hypot(s.vx, s.vy), a = Math.hypot(...orbitAccel(p.moon)(s.x, s.y, st.t));
    const bound = el.energy < 0, hits = el.rp < R_EARTH;
    const type = st.crashed ? 'Impacted Earth' : hits ? 'Impact trajectory' : !bound ? (el.e < 1.002 ? 'Parabolic escape' : 'Hyperbolic escape') : el.e < 0.005 ? 'Circular orbit' : 'Elliptical orbit';
    const last = st.sweeps.slice(-2);
    return [
      { label: 'Trajectory', value: type, tone: st.crashed || hits ? 'bad' : bound ? 'good' : 'warn' },
      { label: 'Distance from Earth’s centre', value: q(r / 1000, 'km', 5), raw: r }, { label: 'Speed', value: q(v / 1000, 'km/s', 4), raw: v }, { label: 'Acceleration', value: q(a, 'm/s²', 4), raw: a },
      { label: 'Eccentricity', value: fmt(el.e, 4), raw: el.e }, { label: 'Semi-major axis', value: bound ? q(el.a / 1000, 'km', 5) : '—', raw: el.a },
      { label: 'Periapsis altitude', value: q((el.rp - R_EARTH) / 1000, 'km', 4), raw: el.rp - R_EARTH }, { label: 'Apoapsis altitude', value: bound ? q((el.ra - R_EARTH) / 1000, 'km', 4) : '∞', raw: el.ra },
      { label: 'Period (Kepler III)', value: bound ? q(el.period / 60, 'min', 5) : '—', raw: el.period }, { label: 'Period (measured from motion)', value: st.measured ? q(st.measured / 60, 'min', 5) : 'complete one orbit', raw: st.measured },
      { label: 'Orbits completed', value: String(st.orbits), raw: st.orbits }, { label: 'Specific energy', value: q(el.energy / 1e6, 'MJ/kg', 5), raw: el.energy },
      { label: 'Area per sweep (last two)', value: last.length === 2 ? last.map((x) => fmt(x.area / 1e12, 4)).join(' · ') + ' ×10⁶ km²' : '—' },
    ];
  },
  draw: (st, p, g, c) => {
    const s = st.s, pos = world(s.x, s.y), R = R_EARTH * SC;
    g.sun([0.55, 0.6, 0.55], [2.1, 2.05, 1.95]); g.sun([-0.7, -0.2, -0.5], [0.15, 0.25, 0.7]);
    g.sphere([0, 0, 0], R, { color: [0.03, 0.13, 0.34], color2: [0.14, 0.3, 0.1], surface: SURF.earth }, { id: 'earth', rot: [0.15, c.time * 0.03, 0] });
    g.atmosphere([0, 0, 0], R, [0.3, 0.55, 1]);
    const k = initial(p);
    if (p.predicted) {
      const el = k.el, l = (el.h * el.h) / MU;
      let prev: V3 | null = null;
      for (let i = 0; i <= 360; i++) {
        const nu = -Math.PI + (i / 360) * 2 * Math.PI, den = 1 + el.e * Math.cos(nu);
        if (den < 0.08) { prev = null; continue; }
        const rr = l / den, th = el.argp + (el.h >= 0 ? nu : -nu), pt = world(rr * Math.cos(th), rr * Math.sin(th));
        if (prev && i % 3 !== 0) g.line(prev, pt, [0.5, 0.65, 1], 1.1, 0.5);
        prev = pt;
      }
      for (const [rr, th, name] of [[el.rp, el.argp, 'periapsis'], [el.ra, el.argp + Math.PI, 'apoapsis']] as const) if (Number.isFinite(rr) && rr > R_EARTH && el.e > 0.02) { const pt = world(rr * Math.cos(th), rr * Math.sin(th)); g.sprite(pt, [0.6, 0.75, 1], 0.14, 0.9); g.label([pt[0], 0.35, pt[2]], `${name} ${fmt((rr - R_EARTH) / 1000)} km`, 'dim'); }
    }
    if (p.sweep) {
      const wedges = [...st.sweeps, { pts: [...st.pts, [s.x, s.y] as [number, number]], area: st.areaNow }].slice(-9);
      wedges.forEach((w, i) => {
        if (w.pts.length < 2 || i % 2 !== 0) return;
        const pos3: number[] = [0, -0.01, 0], idx: number[] = [], nor: number[] = [0, 1, 0];
        for (const [x, y] of w.pts) { const v = world(x, y); pos3.push(v[0], -0.01, v[2]); nor.push(0, 1, 0); }
        for (let j = 1; j < w.pts.length; j++) idx.push(0, j, j + 1);
        g.custom('wedge' + i, { positions: new Float32Array(pos3), normals: new Float32Array(nor), indices: new Uint32Array(idx) }, { color: [0.12, 0.3, 0.75], surface: SURF.flat, opacity: 0.17 });
      });
    }
    if (p.trails) g.polyline(st.trail, [0.45, 0.85, 1], 2.4, 0.95, true, true);
    g.sphere(pos, 0.14, { color: [0.85, 0.88, 0.95], metal: 0.7, rough: 0.3, emissive: 0.2 }, { id: 'probe', pick: 0.5 });
    g.sprite(pos, st.crashed ? [1, 0.4, 0.1] : [0.5, 0.85, 1], st.crashed ? 1 : 0.45, 0.85);
    if (p.vectors && !st.crashed) {
      const v = Math.hypot(s.vx, s.vy), [ax, ay] = orbitAccel(p.moon)(s.x, s.y, st.t), a = Math.hypot(ax, ay), a0 = MU / k.r ** 2;
      const Lv = clamp((v / k.vc) * 2, 0.3, 4.5), La = clamp((a / a0) * 1.3, 0.2, 3.5);
      g.arrow(pos, [pos[0] + (s.vx / v) * Lv, 0, pos[2] - (s.vy / v) * Lv], [0.35, 0.9, 1], 0.035, 'v');
      g.arrow(pos, [pos[0] + (ax / a) * La, 0, pos[2] - (ay / a) * La], [1, 0.66, 0.3], 0.035, 'a');
    }
    if (p.moon > 0) { const [mx, my] = moonAt(st.t), m = world(mx, my); g.sphere(m, 0.5 * Math.cbrt(Math.max(p.moon, 1)), { color: [0.36, 0.35, 0.34], color2: [0.72, 0.7, 0.67], surface: SURF.moon }, { id: 'moon' }); g.circle([0, 0, 0], EARTH_MOON_DISTANCE * SC, [0.4, 0.45, 0.6], 1, 0.2); g.label([m[0], 1.2, m[2]], `Moon × ${fmt(p.moon)}`, 'name'); }
  },
  inspect: (id, st, p) => {
    if (id === 'earth') return { title: 'Earth', subtitle: 'Reference values', rows: [{ label: 'Mass', value: q(M_EARTH, 'kg', 5) }, { label: 'Mean radius', value: q(R_EARTH / 1000, 'km', 4) }, { label: 'GM', value: q(MU, 'm³/s²', 5) }] };
    if (id === 'moon') return { title: 'Perturbing Moon', rows: [{ label: 'Mass', value: q(M_MOON * p.moon, 'kg') }, { label: 'Orbit radius (circular)', value: q(EARTH_MOON_DISTANCE / 1000, 'km', 4) }] };
    const s = st.s;
    return { title: 'Probe (negligible mass)', rows: [{ label: 'Altitude', value: q((Math.hypot(s.x, s.y) - R_EARTH) / 1000, 'km', 5) }, { label: 'Speed', value: q(Math.hypot(s.vx, s.vy) / 1000, 'km/s', 4) }, { label: 'Angular momentum', value: q(s.x * s.vy - s.y * s.vx, 'm²/s', 5) }] };
  },
  chart: (st, p) => {
    const k = initial(p), el = k.el, pts: [number, number][] = [];
    const hi = Number.isFinite(el.ra) ? Math.max(el.ra, el.rp * 1.2) : k.r * 5;
    for (let i = 0; i <= 80; i++) { const r = el.rp + ((hi - el.rp) * i) / 80; pts.push([r / 1000, Math.sqrt(Math.max(0, 2 * (el.energy + MU / r))) / 1000]); }
    return { title: 'Vis-viva: speed against distance', x: 'r (km)', y: 'km/s', series: [{ name: 'v(r)', pts }], marker: p.moon ? undefined : [Math.hypot(st.s.x, st.s.y) / 1000, Math.hypot(st.s.vx, st.s.vy) / 1000] };
  },
  equations: [
    { title: 'Vis-viva equation', tex: 'v^2=GM\\left(\\dfrac{2}{r}-\\dfrac{1}{a}\\right)', vars: [['v', 'orbital speed', 'm/s'], ['r', 'distance from Earth’s centre', 'm'], ['a', 'semi-major axis (negative for hyperbolas)', 'm']] },
    { title: 'Kepler’s third law', tex: 'T=2\\pi\\sqrt{\\dfrac{a^3}{GM}}', vars: [['T', 'orbital period', 's']] },
    { title: 'Eccentricity from the state vector', tex: '\\mathbf e=\\dfrac{\\mathbf v\\times\\mathbf h}{GM}-\\hat{\\mathbf r},\\qquad \\mathbf h=\\mathbf r\\times\\mathbf v', vars: [['e', '0 circle, <1 ellipse, 1 parabola, >1 hyperbola', '—'], ['h', 'specific angular momentum', 'm²/s']] },
  ],
  assumptions: ['Earth is a fixed point mass; the probe’s own mass is negligible.', 'No atmosphere, so low orbits do not decay.', 'The optional Moon follows a fixed circle and is integrated as a restricted three-body problem.', 'Motion is in one plane; Earth’s oblateness is ignored.'],
  learn: {
    observe: 'The same starting point gives a circle, an ellipse, an impact or an escape depending only on the starting velocity. Shaded wedges cover equal times.',
    law: 'Kepler’s three laws, which follow from an inverse-square central force.',
    variables: 'Speed relative to circular and flight-path angle set eccentricity. Altitude sets the size and period. A massive Moon breaks the repeating ellipse.',
    why: 'Gravity always points at Earth, so angular momentum stays constant. That makes the probe sweep equal areas in equal times: fast near periapsis, slow near apoapsis.',
    world: 'Geostationary satellites sit at 35,786 km where one orbit takes a sidereal day. Transfer orbits to reach it are long ellipses like the ones here.',
  },
  whatIfs: [
    { label: 'What if the speed were exactly circular?', note: 'Eccentricity drops to zero.', apply: () => ({ speed: 1, angle: 0 }) },
    { label: 'What if speed reached √2 × circular?', note: 'The escape threshold.', apply: () => ({ speed: 1.415, angle: 0 }) },
    { label: 'What if the starting distance from the centre doubled?', note: 'Longer period: T ∝ a^1.5.', apply: (p) => ({ alt: Math.min(36000, (R_EARTH / 1000 + p.alt) * 2 - R_EARTH / 1000) }) },
    { label: 'What if a heavy Moon tugged on it?', note: 'The ellipse precesses and deforms.', apply: () => ({ moon: 60 }) },
  ],
  challenge: { title: 'Circularise the orbit', prompt: 'Adjust the starting velocity until eccentricity is below 0.01, then fly one full orbit without hitting Earth.',
    check: (st) => { const el = elements(st.s.x, st.s.y, st.s.vx, st.s.vy, MU); return { pass: el.e < 0.01 && st.orbits >= 1 && !st.crashed, status: `e = ${el.e.toFixed(4)}, orbits completed: ${st.orbits}` }; } },
});
