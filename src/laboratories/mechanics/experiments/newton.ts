import { defineExperiment, Params } from '../../../engine/simulation/types';
import { inclineStep } from '../physics/mechanics';
import { SURF } from '../../../engine/renderer/scene';
import { V3, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

interface State { x: number; v: number; t: number; hist: [number, number][] }
const applied = (p: Params, t: number) => (t < p.duration || p.duration >= 10 ? p.force : 0);
const as = (p: Params, t: number) => ({ mass: p.mass, angle: 0, mus: 0, muk: 0, push: applied(p, t), g: 9.81 });
const TRACK = 20;
export const newtonExp = defineExperiment<State>({
  id: 'newton-laws', lab: 'mechanics', name: 'Newton’s Laws', blurb: 'Push a cart on an air track and watch force, mass and acceleration.',
  params: [
    { key: 'force', label: 'Applied force', type: 'range', unit: 'N', min: -50, max: 50, step: 0.5 },
    { key: 'mass', label: 'Cart mass', type: 'range', unit: 'kg', min: 0.5, max: 20, step: 0.1 },
    { key: 'duration', label: 'Push duration', type: 'range', unit: 's', min: 0, max: 10, step: 0.1, reset: true, hint: '10 s keeps the force on. After a shorter push the cart coasts.' },
    { key: 'v0', label: 'Initial velocity', type: 'range', unit: 'm/s', min: -5, max: 5, step: 0.1, reset: true },
  ],
  defaults: { force: 8, mass: 4, duration: 2, v0: 0 },
  view: { target: [0, 1.4, 0], distance: 22, yaw: 0.15, pitch: 0.28 },
  clock: { dt: 0.004, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m. The 20 m frictionless track wraps around at its ends.',
  init: (p) => ({ x: 0, v: p.v0, t: 0, hist: [[0, p.v0]] }),
  step: (s, p, dt) => { inclineStep(as(p, s.t), s, dt); s.t += dt; const last = s.hist[s.hist.length - 1]; if (s.t - last[0] > 0.1) { s.hist.push([s.t, s.v]); if (s.hist.length > 200) s.hist.shift(); } },
  measure: (s, p) => {
    const F = applied(p, s.t), a = F / p.mass;
    return [
      { label: 'Net force now', value: q(F, 'N'), raw: F }, { label: 'Acceleration a = F/m', value: q(a, 'm/s²', 4), raw: a, tone: 'good' },
      { label: 'Velocity', value: q(s.v, 'm/s', 4), raw: s.v }, { label: 'Displacement', value: q(s.x, 'm', 4), raw: s.x },
      { label: 'Momentum mv', value: q(p.mass * s.v, 'kg·m/s', 4) }, { label: 'Kinetic energy', value: q(0.5 * p.mass * s.v ** 2, 'J', 4) },
      { label: 'Reaction force on the pusher', value: q(-F, 'N') },
      { label: 'Which law is showing', value: F === 0 ? 'First law: constant velocity' : 'Second law: F = ma' },
    ];
  },
  draw: (s, p, g) => {
    g.studio(); g.tint = [1, 0.62, 0.28]; g.floor(0, 32, [0.022, 0.024, 0.036], [0.25, 0.28, 0.58]);
    g.box([0, 0.75, 0], [TRACK + 1.6, 0.25, 1.5], { color: [0.2, 0.23, 0.3], metal: 0.85, rough: 0.35, surface: SURF.brushed });
    for (const x of [-9, -3, 3, 9]) { g.box([x, 0.32, 0], [0.5, 0.64, 1.1], { color: [0.08, 0.09, 0.13], metal: 0.6, rough: 0.5 }); g.shadow([x, 0.012, 0], 0.9); }
    for (let i = -10; i <= 10; i += 2) { g.line([i, 0.89, 0.76], [i, 0.62, 0.76], [1, 0.8, 0.5], 1.4, 0.8); g.label([i, 0.35, 1], `${i} m`, 'dim'); }
    const x = ((((s.x + TRACK / 2) % TRACK) + TRACK) % TRACK) - TRACK / 2, size = 0.7 + 0.35 * Math.cbrt(p.mass), y = 0.9 + size / 2;
    g.box([x, y, 0], [size * 1.35, size, 1.1], { color: [0.85, 0.42, 0.12], metal: 0.55, rough: 0.3 }, { id: 'cart' });
    g.box([x, y + size / 2 + 0.06, 0], [size * 1.1, 0.1, 0.85], { color: [0.7, 0.72, 0.78], metal: 0.9, rough: 0.25 });
    g.label([x, y + size / 2 + 0.55, 0], `${fmt(p.mass)} kg`, 'name');
    const F = applied(p, s.t);
    if (F) { const L = clamp(Math.abs(F) * 0.09, 0.3, 4.5) * Math.sign(F); const from: V3 = [x - Math.sign(F) * size * 0.7 - L, y, 0]; g.arrow(from, [x - Math.sign(F) * size * 0.7, y, 0], [0.35, 0.9, 1], 0.07, `F ${fmt(F)} N`); g.arrow([from[0] + L, y - 0.3, 0.75], [from[0], y - 0.3, 0.75], [1, 0.45, 0.55], 0.035, 'reaction'); }
    if (Math.abs(s.v) > 0.02) g.arrow([x, y + size / 2 + 1.15, 0], [x + clamp(s.v * 0.35, -5, 5), y + size / 2 + 1.15, 0], [0.55, 1, 0.65], 0.045, `v ${fmt(s.v)} m/s`);
  },
  inspect: (_id, s, p) => ({ title: 'Cart', subtitle: 'Rigid body on a frictionless track', rows: [{ label: 'Mass', value: q(p.mass, 'kg') }, { label: 'Weight', value: q(p.mass * 9.81, 'N') }, { label: 'Normal force from track', value: q(p.mass * 9.81, 'N') }, { label: 'Velocity', value: q(s.v, 'm/s') }] }),
  chart: (s) => ({ title: 'Velocity against time (slope = acceleration)', x: 't (s)', y: 'v (m/s)', series: [{ name: 'v', pts: s.hist }], marker: [s.t, s.v] }),
  equations: [
    { title: 'Second law', tex: '\\sum F = m a', vars: [['\\sum F', 'net force', 'N'], ['m', 'mass', 'kg'], ['a', 'acceleration', 'm/s²']] },
    { title: 'Third law', tex: 'F_{A\\to B}=-F_{B\\to A}', vars: [['F', 'forces of an interaction pair, on different bodies', 'N']] },
    { title: 'Impulse and momentum', tex: '\\Delta (mv)=\\int F\\,dt', vars: [['mv', 'momentum', 'kg·m/s']] },
  ],
  assumptions: ['No friction or air resistance.', 'Force acts along the track and switches off instantly.', 'The track wraps around purely for viewing; displacement keeps counting.'],
  learn: {
    observe: 'The velocity line climbs while pushed and goes flat once the force stops.', law: 'Newton’s three laws of motion.',
    variables: 'Acceleration grows with force and shrinks with mass. Initial velocity shifts the velocity graph without changing its slope.',
    why: 'Force changes motion; it is not needed to maintain it. With nothing to resist, the cart keeps its velocity.', world: 'Spacecraft coast for years after their engines stop, and rockets move by pushing exhaust backwards.',
  },
  whatIfs: [
    { label: 'What if the mass doubled?', note: 'Half the acceleration.', apply: (p) => ({ mass: Math.min(20, p.mass * 2) }) },
    { label: 'What if the force doubled?', note: 'Twice the acceleration.', apply: (p) => ({ force: clamp(p.force * 2, -50, 50) }) },
    { label: 'What if the push lasted 10 s?', note: 'Velocity keeps rising.', apply: () => ({ duration: 10 }) },
  ],
  challenge: { title: 'Exactly 6 metres per second', prompt: 'Start from rest and give the cart a push (shorter than 10 s) that leaves it coasting at 6.0 m/s (±0.1).',
    check: (s, p) => { const coasting = p.duration < 10 && s.t > p.duration + 0.2; return { pass: p.v0 === 0 && coasting && Math.abs(s.v - 6) <= 0.1, status: p.v0 !== 0 ? 'Set the initial velocity to 0.' : coasting ? `Coasting at ${s.v.toFixed(2)} m/s` : `Pushing… v = ${s.v.toFixed(2)} m/s` }; } },
});
