import { defineExperiment } from '../../../engine/simulation/types';
import { pendulumStep, exactPeriod, smallAnglePeriod } from '../physics/mechanics';
import { SURF } from '../../../engine/renderer/scene';
import { V3, DEG, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

interface State { th: number; w: number; t: number; crossings: number[]; hist: [number, number][]; trail: V3[]; held: boolean }
const PIVOT = 7;
const reach = (L: number) => Math.min(6, Math.max(1.6, L * 2));
export const pendulumExp = defineExperiment<State>({
  id: 'pendulum', lab: 'mechanics', name: 'Pendulum Motion', blurb: 'Time a real nonlinear pendulum against the small-angle formula.',
  params: [
    { key: 'L', label: 'Length', type: 'range', unit: 'm', min: 0.2, max: 10, step: 0.001, reset: true },
    { key: 'g', label: 'Gravitational acceleration', type: 'range', unit: 'm/s²', min: 1, max: 25, step: 0.01, reset: true },
    { key: 'angle', label: 'Release angle', type: 'range', unit: '°', min: 1, max: 170, step: 1, reset: true, hint: 'You can also drag the bob.' },
    { key: 'damping', label: 'Damping rate', type: 'range', unit: '1/s', min: 0, max: 1, step: 0.01 },
    { key: 'mass', label: 'Bob mass', type: 'range', unit: 'kg', min: 0.1, max: 10, step: 0.1 },
  ],
  defaults: { L: 1.5, g: 9.81, angle: 35, damping: 0, mass: 1 },
  view: { target: [0, 4, 0], distance: 16, yaw: 0.25, pitch: 0.1 },
  clock: { dt: 0.002, rate: 1, unit: 's' },
  scaleNote: 'The drawn length is compressed for long pendulums; timing uses the true length.',
  init: (p) => ({ th: p.angle * DEG, w: 0, t: 0, crossings: [], hist: [[0, p.angle]], trail: [], held: false }),
  step: (s, p, dt) => {
    if (s.held) return;
    const th0 = s.th;
    pendulumStep(s, p.g, p.L, p.damping, dt); s.t += dt;
    // Record upward zero crossings (interpolated) to measure the period.
    if (th0 < 0 && s.th >= 0) { s.crossings.push(s.t - dt * (s.th / (s.th - th0))); if (s.crossings.length > 6) s.crossings.shift(); }
    const last = s.hist[s.hist.length - 1]; if (s.t - last[0] > 0.04) { s.hist.push([s.t, s.th / DEG]); if (s.hist.length > 220) s.hist.shift(); }
    const L = reach(p.L), pt: V3 = [Math.sin(s.th) * L, PIVOT - Math.cos(s.th) * L, 0], q0 = s.trail[s.trail.length - 1];
    if (!q0 || Math.hypot(pt[0] - q0[0], pt[1] - q0[1]) > 0.08) { s.trail.push(pt); if (s.trail.length > 90) s.trail.shift(); }
  },
  measure: (s, p) => {
    const c = s.crossings, T = c.length > 1 ? c[c.length - 1] - c[c.length - 2] : 0;
    const E = p.mass * (0.5 * (p.L * s.w) ** 2 + p.g * p.L * (1 - Math.cos(s.th)));
    return [
      { label: 'Measured period', value: T ? q(T, 's', 5) : 'swinging…', raw: T, tone: T ? 'good' : undefined },
      { label: 'Small-angle formula 2π√(L/g)', value: q(smallAnglePeriod(p.L, p.g), 's', 5), raw: smallAnglePeriod(p.L, p.g) },
      { label: 'Exact period at release angle (undamped)', value: q(exactPeriod(p.L, p.g, p.angle * DEG), 's', 5), raw: exactPeriod(p.L, p.g, p.angle * DEG) },
      { label: 'Frequency', value: T ? q(1 / T, 'Hz', 4) : '—' }, { label: 'Angle', value: q(s.th / DEG, '°') }, { label: 'Angular velocity', value: q(s.w, 'rad/s') },
      { label: 'Bob speed', value: q(Math.abs(p.L * s.w), 'm/s') }, { label: 'Mechanical energy', value: q(E, 'J', 4), raw: E },
    ];
  },
  draw: (s, p, g) => {
    g.studio(); g.tint = [1, 0.62, 0.28]; g.floor(0, 26, [0.022, 0.024, 0.036], [0.25, 0.28, 0.58]);
    const metal = { color: [0.35, 0.38, 0.46] as V3, metal: 0.9, rough: 0.3, surface: SURF.brushed };
    for (const x of [-5, 5]) { g.cylinder([x, 0, -1.2], [x, PIVOT + 0.3, -1.2], 0.16, metal); g.box([x, 0.12, -1.2], [1.4, 0.24, 1.4], metal); g.shadow([x, 0.012, -1.2], 1.4); }
    g.cylinder([-5, PIVOT + 0.3, -1.2], [5, PIVOT + 0.3, -1.2], 0.13, metal); g.cylinder([0, PIVOT + 0.3, -1.2], [0, PIVOT, 0], 0.1, metal);
    g.sphere([0, PIVOT, 0], 0.17, { color: [0.9, 0.6, 0.2], metal: 0.8, rough: 0.2 });
    const L = reach(p.L), bob: V3 = [Math.sin(s.th) * L, PIVOT - Math.cos(s.th) * L, 0], r = 0.25 + 0.17 * Math.cbrt(p.mass);
    g.cylinder([0, PIVOT, 0], bob, 0.025, { color: [0.75, 0.8, 0.9], metal: 0.8, rough: 0.3 });
    g.sphere(bob, r, { color: [0.9, 0.46, 0.12], metal: 0.8, rough: 0.18 }, { id: 'bob', drag: true, pick: r * 1.5 });
    g.shadow([bob[0], 0.014, 0], r * 1.8, 0.4);
    g.polyline(s.trail, [1, 0.7, 0.35], 2, 0.6, true, true);
    g.dashed([0, PIVOT, 0], [0, PIVOT - L - 1, 0], [0.55, 0.7, 1], 0.22);
    g.circle([0, PIVOT, 0], 1.4, [1, 0.75, 0.45], 1.4, 0.75, 'xy', 40, -Math.PI / 2, -Math.PI / 2 + s.th);
    g.circle([0, PIVOT, 0], L, [0.45, 0.6, 0.9], 1, 0.2, 'xy', 80, -Math.PI / 2 - p.angle * DEG, -Math.PI / 2 + p.angle * DEG);
    g.label([1.9, PIVOT - 0.9, 0], `θ ${(s.th / DEG).toFixed(1)}°`, 'measure'); g.label([bob[0], bob[1] - r - 0.5, 0], `L ${fmt(p.L)} m`, 'name');
    const speed = p.L * s.w; if (Math.abs(speed) > 0.05) { const d: V3 = [Math.cos(s.th), Math.sin(s.th), 0], k = clamp(speed * 0.55, -3.5, 3.5); g.arrow(bob, [bob[0] + d[0] * k, bob[1] + d[1] * k, 0], [0.35, 0.9, 1], 0.035, 'v'); }
  },
  drag: { plane: 'xy', start: (_id, s) => { s.held = true; }, move: (_id, pt, _s, p, set) => { const a = Math.round(clamp(Math.abs(Math.atan2(pt[0], PIVOT - pt[1])) / DEG, 1, 170)); if (a !== p.angle) set({ angle: a }); }, end: (s) => { s.held = false; } },
  inspect: (_id, s, p) => ({ title: 'Bob', rows: [{ label: 'Mass', value: q(p.mass, 'kg') }, { label: 'Speed', value: q(Math.abs(p.L * s.w), 'm/s') }, { label: 'String tension', value: q(p.mass * (p.g * Math.cos(s.th) + p.L * s.w * s.w), 'N') }] , note: 'For release angles above 90° a real string could go slack. This model uses a rigid rod.' }),
  chart: (s) => ({ title: 'Angle against time', x: 't (s)', y: 'θ (°)', series: [{ name: 'θ(t)', pts: s.hist }] }),
  equations: [
    { title: 'Equation of motion (integrated with RK4)', tex: '\\ddot\\theta=-\\dfrac{g}{L}\\sin\\theta-\\gamma\\dot\\theta', vars: [['\\theta', 'angle from vertical', 'rad'], ['L', 'length', 'm'], ['\\gamma', 'damping rate', '1/s']] },
    { title: 'Small-angle period', tex: 'T_0=2\\pi\\sqrt{L/g}', vars: [['T_0', 'period when sin θ ≈ θ', 's']] },
    { title: 'Exact large-angle period', tex: 'T=\\dfrac{T_0}{\\operatorname{AGM}\\!\\left(1,\\cos\\frac{\\theta_0}{2}\\right)}', vars: [['\\operatorname{AGM}', 'arithmetic–geometric mean', '—'], ['\\theta_0', 'release angle', 'rad']] },
  ],
  assumptions: ['Rigid massless rod and point bob.', 'Damping proportional to angular velocity.', 'Mass has no effect on the motion in this model, only on energy and tension.'],
  learn: {
    observe: 'A steady swing whose period barely depends on how far you pull it back, until the angles grow large.', law: 'Newton’s second law for rotation about the pivot.',
    variables: 'Length and gravity set the period. Release angle adds a small correction. Mass does nothing to the timing.', why: 'The restoring torque is proportional to sin θ. For small angles that is almost proportional to θ, the condition for simple harmonic motion.',
    world: 'Pendulum clocks kept time for centuries, and careful period measurements map variations in Earth’s gravity.',
  },
  whatIfs: [
    { label: 'What if the length were four times longer?', note: 'The period doubles.', apply: (p) => ({ L: Math.min(10, p.L * 4) }) },
    { label: 'What if gravity were lunar?', note: 'About 2.5 times slower.', apply: () => ({ g: 1.62 }) },
    { label: 'What if you released it from 150°?', note: 'The small-angle formula fails badly.', apply: () => ({ angle: 150 }) },
    { label: 'What if the bob were ten times heavier?', note: 'The timing does not change.', apply: (p) => ({ mass: Math.min(10, p.mass * 10) }) },
  ],
  challenge: { title: 'A two-second period', prompt: 'On Earth gravity with no damping, tune the pendulum so its measured period is 2.000 s (±0.01 s).',
    check: (s, p) => { const c = s.crossings, T = c.length > 1 ? c[c.length - 1] - c[c.length - 2] : 0, ok = Math.abs(p.g - 9.81) < 0.005 && p.damping === 0; return { pass: ok && T > 0 && Math.abs(T - 2) <= 0.01, status: !ok ? 'Use g = 9.81 and zero damping.' : T ? `Measured ${T.toFixed(4)} s` : 'Wait for two full swings…' }; } },
});
