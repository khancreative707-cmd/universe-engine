import { defineExperiment } from '../../../engine/simulation/types';
import { collide, kinetic } from '../physics/mechanics';
import { SURF } from '../../../engine/renderer/scene';
import { V3, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

interface State { x1: number; x2: number; v1: number; v2: number; hit: boolean; t: number }
const width = (m: number) => 0.7 + 0.4 * Math.cbrt(m);
export const collisionExp = defineExperiment<State>({
  id: 'collisions', lab: 'mechanics', name: 'Collisions', blurb: 'Crash two carts and audit momentum and energy.',
  params: [
    { key: 'm1', label: 'Mass of cart 1', type: 'range', unit: 'kg', min: 0.2, max: 20, step: 0.1, reset: true },
    { key: 'u1', label: 'Velocity of cart 1', type: 'range', unit: 'm/s', min: -8, max: 8, step: 0.1, reset: true },
    { key: 'm2', label: 'Mass of cart 2', type: 'range', unit: 'kg', min: 0.2, max: 20, step: 0.1, reset: true },
    { key: 'u2', label: 'Velocity of cart 2', type: 'range', unit: 'm/s', min: -8, max: 8, step: 0.1, reset: true },
    { key: 'e', label: 'Coefficient of restitution', type: 'range', unit: '', min: 0, max: 1, step: 0.01, reset: true, hint: '1 is perfectly elastic, 0 means the carts stick.' },
  ],
  defaults: { m1: 2, u1: 4, m2: 5, u2: -1, e: 1 },
  view: { target: [0, 1.4, 0], distance: 20, yaw: 0.1, pitch: 0.26 },
  clock: { dt: 0.002, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m. Carts start 10 m apart (centre to centre).',
  init: (p) => ({ x1: -5, x2: 5, v1: p.u1, v2: p.u2, hit: false, t: 0 }),
  step: (s, p, dt) => {
    const gap = (width(p.m1) + width(p.m2)) / 2;
    const next = s.x2 + s.v2 * dt - (s.x1 + s.v1 * dt);
    if (!s.hit && next <= gap && s.v1 > s.v2) {
      // Advance exactly to contact, exchange momentum, then finish the step.
      const tc = clamp((s.x2 - s.x1 - gap) / (s.v1 - s.v2), 0, dt);
      s.x1 += s.v1 * tc; s.x2 += s.v2 * tc;
      [s.v1, s.v2] = collide(p.m1, s.v1, p.m2, s.v2, p.e); s.hit = true;
      s.x1 += s.v1 * (dt - tc); s.x2 += s.v2 * (dt - tc);
    } else { s.x1 += s.v1 * dt; s.x2 += s.v2 * dt; }
    s.t += dt;
  },
  measure: (s, p) => {
    const pi = p.m1 * p.u1 + p.m2 * p.u2, pn = p.m1 * s.v1 + p.m2 * s.v2, ki = kinetic(p.m1, p.u1) + kinetic(p.m2, p.u2), kn = kinetic(p.m1, s.v1) + kinetic(p.m2, s.v2);
    const [f1, f2] = collide(p.m1, p.u1, p.m2, p.u2, p.e);
    return [
      { label: 'Status', value: s.hit ? 'After the collision' : p.u1 > p.u2 ? 'Approaching' : 'These velocities never collide', tone: s.hit ? 'good' : p.u1 > p.u2 ? undefined : 'warn' },
      { label: 'Cart 1 velocity', value: q(s.v1, 'm/s', 4), raw: s.v1 }, { label: 'Cart 2 velocity', value: q(s.v2, 'm/s', 4), raw: s.v2 },
      { label: 'Total momentum before', value: q(pi, 'kg·m/s', 4), raw: pi }, { label: 'Total momentum now', value: q(pn, 'kg·m/s', 4), raw: pn },
      { label: 'Kinetic energy before', value: q(ki, 'J', 4), raw: ki }, { label: 'Kinetic energy now', value: q(kn, 'J', 4), raw: kn },
      { label: 'Energy converted to heat and sound', value: q(ki - kn, 'J', 3), raw: ki - kn },
      { label: 'Predicted final velocities', value: p.u1 > p.u2 ? `${fmt(f1)} and ${fmt(f2)} m/s` : '—' },
    ];
  },
  draw: (s, p, g) => {
    g.studio(); g.tint = [1, 0.62, 0.28]; g.floor(0, 32, [0.022, 0.024, 0.036], [0.25, 0.28, 0.58]);
    g.box([0, 0.75, 0], [24, 0.25, 1.6], { color: [0.2, 0.23, 0.3], metal: 0.85, rough: 0.35, surface: SURF.brushed });
    for (const x of [-10, -3.5, 3.5, 10]) { g.box([x, 0.32, 0], [0.5, 0.64, 1.2], { color: [0.08, 0.09, 0.13], metal: 0.6, rough: 0.5 }); g.shadow([x, 0.012, 0], 0.9); }
    for (let i = -10; i <= 10; i += 5) g.label([i, 0.35, 1.1], `${i} m`, 'dim');
    ([[s.x1, s.v1, p.m1, [0.85, 0.42, 0.12], '1'], [s.x2, s.v2, p.m2, [0.15, 0.45, 0.85], '2']] as const).forEach(([x, v, m, col, name]) => {
      if (Math.abs(x) > 14) return;
      const w = width(m), y = 0.9 + w / 2;
      g.box([x, y, 0], [w, w, 1.15], { color: [...col] as V3, metal: 0.55, rough: 0.28 }, { id: 'cart' + name });
      g.label([x, y + w / 2 + 0.45, 0], `cart ${name} · ${fmt(m)} kg`, 'name');
      if (Math.abs(v) > 0.02) g.arrow([x, y + w / 2 + 1.7, 0], [x + v * 0.45, y + w / 2 + 1.7, 0], [0.5, 1, 0.7], 0.045, `${fmt(v)} m/s`);
    });
    const com = (p.m1 * s.x1 + p.m2 * s.x2) / (p.m1 + p.m2);
    if (Math.abs(com) < 13) { g.sprite([com, 1.05, 0.9], [1, 1, 1], 0.2, 0.9); g.label([com, 0.65, 1.5], 'centre of mass', 'dim'); }
  },
  inspect: (id, s, p) => { const one = id === 'cart1', m = one ? p.m1 : p.m2, v = one ? s.v1 : s.v2; return { title: one ? 'Cart 1' : 'Cart 2', rows: [{ label: 'Mass', value: q(m, 'kg') }, { label: 'Velocity', value: q(v, 'm/s') }, { label: 'Momentum', value: q(m * v, 'kg·m/s') }, { label: 'Kinetic energy', value: q(kinetic(m, v), 'J') }] }; },
  equations: [
    { title: 'Momentum conservation', tex: 'm_1u_1+m_2u_2=m_1v_1+m_2v_2', vars: [['u', 'velocity before', 'm/s'], ['v', 'velocity after', 'm/s'], ['m', 'mass', 'kg']] },
    { title: 'Restitution', tex: 'e=\\dfrac{v_2-v_1}{u_1-u_2}', vars: [['e', '1 elastic, 0 perfectly inelastic', '—']] },
  ],
  assumptions: ['One-dimensional, head-on collision.', 'Instantaneous impact with a constant coefficient of restitution.', 'No friction or external forces.'],
  learn: {
    observe: 'Velocities jump at contact while the centre of mass glides on unchanged.', law: 'Conservation of momentum, plus the restitution relation for energy loss.',
    variables: 'The mass ratio decides which cart rebounds. e sets how much kinetic energy survives.', why: 'The two contact forces are equal and opposite, so their impulses cancel in the total momentum.',
    world: 'Crumple zones lower e to turn kinetic energy into deformation; Newton’s cradle approaches e = 1.',
  },
  whatIfs: [
    { label: 'What if the carts stuck together?', note: 'Maximum energy loss allowed by momentum conservation.', apply: () => ({ e: 0 }) },
    { label: 'What if the masses were equal?', note: 'Elastic equal masses swap velocities.', apply: (p) => ({ m2: p.m1, e: 1 }) },
    { label: 'What if cart 2 were very heavy?', note: 'Cart 1 rebounds like off a wall.', apply: () => ({ m2: 20, u2: 0 }) },
  ],
  challenge: { title: 'Stop cart 1 dead', prompt: 'With cart 2 initially at rest, choose masses and restitution so cart 1 stops completely after impact (|v| < 0.05 m/s) while moving at least 2 m/s before.',
    check: (s, p) => ({ pass: s.hit && p.u2 === 0 && p.u1 >= 2 && Math.abs(s.v1) < 0.05, status: p.u2 !== 0 ? 'Set cart 2 velocity to 0.' : s.hit ? `Cart 1 leaves at ${s.v1.toFixed(2)} m/s` : 'Waiting for the collision…' }) },
});
