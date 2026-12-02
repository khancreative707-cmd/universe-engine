import { defineExperiment, Params } from '../../../engine/simulation/types';
import { inclineForces, inclineStep, Incline } from '../physics/mechanics';
import { SURF, Scene } from '../../../engine/renderer/scene';
import { V3, DEG, clamp, add, scale } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

const model = (p: Params): Incline => ({ mass: p.mass, angle: p.angle, mus: p.mus, muk: Math.min(p.muk, p.mus), push: p.push, g: 9.81 });
const HALF = 5; // block starts mid-ramp; positions are metres along the slope
interface State { x: number; v: number; t: number; end: boolean }
export const frictionExp = defineExperiment<State>({
  id: 'friction', lab: 'mechanics', name: 'Friction', blurb: 'Tilt a ramp and find the point where static friction gives way.',
  params: [
    { key: 'angle', label: 'Ramp angle', type: 'range', unit: '°', min: 0, max: 60, step: 0.1, reset: true },
    { key: 'mass', label: 'Block mass', type: 'range', unit: 'kg', min: 0.5, max: 20, step: 0.1, reset: true },
    { key: 'mus', label: 'Static friction coefficient μs', type: 'range', unit: '', min: 0, max: 1.2, step: 0.01, reset: true },
    { key: 'muk', label: 'Kinetic friction coefficient μk', type: 'range', unit: '', min: 0, max: 1.2, step: 0.01, reset: true, hint: 'Capped at μs.' },
    { key: 'push', label: 'Applied force up the slope', type: 'range', unit: 'N', min: -100, max: 150, step: 0.5, reset: true },
  ],
  defaults: { angle: 18, mass: 5, mus: 0.5, muk: 0.35, push: 0 },
  view: { target: [0, 2.2, 0], distance: 17, yaw: 0.28, pitch: 0.2 },
  clock: { dt: 0.002, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m along a 10 m ramp.',
  init: () => ({ x: 0, v: 0, t: 0, end: false }),
  step: (s, p, dt) => { if (s.end) return; inclineStep(model(p), s, dt); s.t += dt; if (Math.abs(s.x) >= HALF - 0.5) { s.x = clamp(s.x, -HALF + 0.5, HALF - 0.5); s.end = true; } },
  measure: (s, p) => {
    const f = inclineForces(model(p), s.v);
    return [
      { label: 'State', value: s.end ? 'Reached the end stop' : f.stuck ? 'At rest: static friction holds' : 'Sliding: kinetic friction', tone: f.stuck ? 'good' : 'warn' },
      { label: 'Normal force N = mg cos θ', value: q(f.N, 'N', 4), raw: f.N }, { label: 'Gravity along slope mg sin θ', value: q(f.weightAlong, 'N', 4), raw: f.weightAlong },
      { label: 'Maximum static friction μsN', value: q(f.maxStatic, 'N', 4), raw: f.maxStatic }, { label: 'Friction force now', value: q(Math.abs(f.friction), 'N', 4), raw: Math.abs(f.friction) },
      { label: 'Net force along slope', value: q(f.net, 'N'), raw: f.net }, { label: 'Acceleration', value: q(s.end ? 0 : f.a, 'm/s²', 4), raw: f.a },
      { label: 'Velocity (up-slope positive)', value: q(s.end ? 0 : s.v, 'm/s'), raw: s.v }, { label: 'Distance moved', value: q(s.x, 'm'), raw: s.x },
      { label: 'Slip angle atan μs', value: q(Math.atan(p.mus) / DEG, '°', 4), raw: Math.atan(p.mus) / DEG },
    ];
  },
  draw: (s, p, g: Scene) => {
    g.studio(); g.tint = [1, 0.62, 0.28]; g.floor(0, 28, [0.022, 0.024, 0.036], [0.25, 0.28, 0.58]);
    const th = p.angle * DEG, u: V3 = [Math.cos(th), Math.sin(th), 0], n: V3 = [-Math.sin(th), Math.cos(th), 0];
    const mid: V3 = [0, 0.45 + HALF * Math.sin(th), 0];
    g.box(add(mid, scale(n, -0.18)), [HALF * 2, 0.3, 2.2], { color: [0.2, 0.23, 0.3], metal: 0.8, rough: 0.4, surface: SURF.brushed }, { rot: [0, 0, th], id: 'ramp' });
    const top = add(mid, scale(u, HALF * 0.9)), low = add(mid, scale(u, -HALF * 0.9));
    for (const q0 of [top, low]) { const h = Math.max(0.1, q0[1] - 0.45); g.cylinder([q0[0], 0, -0.7], [q0[0], h, -0.7], 0.13, { color: [0.5, 0.55, 0.65], metal: 0.9, rough: 0.3 }); g.cylinder([q0[0], 0, 0.7], [q0[0], h, 0.7], 0.13, { color: [0.5, 0.55, 0.65], metal: 0.9, rough: 0.3 }); g.shadow([q0[0], 0.012, 0], 1.2); }
    for (const e of [-HALF + 0.05, HALF - 0.05]) g.box(add(add(mid, scale(u, e)), scale(n, 0.12)), [0.15, 0.35, 2.2], { color: [0.9, 0.6, 0.2], metal: 0.5, rough: 0.4 }, { rot: [0, 0, th] });
    const c = add(add(mid, scale(u, s.x)), scale(n, 0.47));
    g.box(c, [0.9, 0.9, 0.9], { color: [0.85, 0.42, 0.12], metal: 0.35, rough: 0.45 }, { rot: [0, 0, th], id: 'block' });
    g.label(add(c, [0, 1.5, 0]), `${fmt(p.mass)} kg`, 'name');
    const f = inclineForces(model(p), s.v), k = 3 / Math.max(p.mass * 9.81, 20), front = add(c, [0, 0, 0.55]);
    const arrow = (dir: V3, mag: number, col: V3, name: string) => { if (Math.abs(mag) > 0.05) g.arrow(front, add(front, scale(dir, clamp(mag * k, -5, 5))), col, 0.045, `${name} ${fmt(Math.abs(mag))} N`); };
    arrow([0, -1, 0], p.mass * 9.81, [0.8, 0.6, 1], 'mg'); arrow(n, f.N, [0.45, 0.8, 1], 'N'); if (!s.end) arrow(u, f.friction, [1, 0.45, 0.5], 'f'); arrow(u, p.push, [0.5, 1, 0.65], 'F');
    g.circle([low[0], low[1], 0], 1.6, [1, 0.75, 0.45], 1.4, 0.7, 'xy', 24, 0, th); g.label([low[0] + 2.2, low[1] + 0.2, 0], `θ ${fmt(p.angle)}°`, 'measure');
  },
  inspect: (id, s, p) => id === 'ramp' ? { title: 'Ramp surface', rows: [{ label: 'Angle', value: q(p.angle, '°') }, { label: 'μs', value: fmt(p.mus) }, { label: 'μk', value: fmt(Math.min(p.muk, p.mus)) }] } : { title: 'Block', rows: [{ label: 'Mass', value: q(p.mass, 'kg') }, { label: 'Weight', value: q(p.mass * 9.81, 'N') }, { label: 'Velocity', value: q(s.v, 'm/s') }] },
  chart: (_s, p) => { const a: [number, number][] = [], b: [number, number][] = []; for (let t = 0; t <= 60; t++) { const f = inclineForces(model({ ...p, angle: t }), 0); a.push([t, Math.abs(f.along)]); b.push([t, f.maxStatic]); } return { title: 'When does it slip?', x: 'angle (°)', y: 'N', series: [{ name: 'driving force', pts: a }, { name: 'max static', pts: b, dashed: true }], marker: [p.angle, Math.abs(inclineForces(model(p), 0).along)] }; },
  equations: [
    { title: 'Coulomb friction model', tex: 'f_s\\le\\mu_s N,\\qquad f_k=\\mu_k N', vars: [['f', 'friction force', 'N'], ['\\mu', 'coefficient of friction', '—'], ['N', 'normal force', 'N']] },
    { title: 'Incline', tex: 'N=mg\\cos\\theta,\\qquad ma=F-mg\\sin\\theta+f', vars: [['\\theta', 'ramp angle', '°'], ['F', 'applied force up-slope', 'N'], ['g', '9.81', 'm/s²']] },
  ],
  assumptions: ['Friction coefficients are constant and independent of speed and contact area.', 'The block slides without tipping or rolling.', 'μk is limited to μs.'],
  learn: {
    observe: 'The block stays put until the slope force beats the static limit, then accelerates steadily.', law: 'Newton’s second law with the Coulomb dry-friction model.',
    variables: 'Angle changes both the driving force and the normal force. With no applied force the slip angle depends only on μs, not on mass.',
    why: 'Static friction supplies exactly what is needed up to a maximum. Once sliding, the usually smaller kinetic value applies.', world: 'Road grades, tyre braking distances and conveyor belts are designed around these coefficients.',
  },
  whatIfs: [
    { label: 'What if friction disappeared?', note: 'Acceleration becomes g sin θ.', apply: () => ({ mus: 0, muk: 0 }) },
    { label: 'What if the surface were rubber on concrete?', note: 'Illustrative μ values near 1.', apply: () => ({ mus: 1.0, muk: 0.8 }) },
    { label: 'What if the block were four times heavier?', note: 'With no push, the motion is unchanged.', apply: (p) => ({ mass: Math.min(20, p.mass * 4) }) },
    { label: 'What if the ramp were 35°?', note: 'Beyond the slip angle for μs = 0.5.', apply: () => ({ angle: 35 }) },
  ],
  challenge: { title: 'On the verge', prompt: 'With no applied force and μs of at least 0.3, set the angle within 0.3° below the slip angle so the block still holds.',
    check: (s, p) => { const crit = Math.atan(p.mus) / DEG, gap = crit - p.angle; return { pass: p.push === 0 && p.mus >= 0.3 && gap >= 0 && gap <= 0.3 && Math.abs(s.x) < 1e-9, status: p.push !== 0 ? 'Set the applied force to 0.' : p.mus < 0.3 ? 'Use μs ≥ 0.3.' : gap < 0 ? `${(-gap).toFixed(2)}° too steep` : `${gap.toFixed(2)}° below the slip angle` }; } },
});
