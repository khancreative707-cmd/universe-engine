import { defineExperiment, Params } from '../../../engine/simulation/types';
import { projectile as model } from '../physics/mechanics';
import { SURF } from '../../../engine/renderer/scene';
import { V3, clamp, DEG } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

const solve = (p: Params) => model(p.v0, p.angle, p.g, p.h0);
/** Metres per scene unit; chosen from the trajectory so it stays in frame. */
const scaleOf = (p: Params) => { const k = solve(p); return Math.max(k.range / 20, k.maxHeight / 9, 1); };
export const projectileExp = defineExperiment<{ t: number; fired: boolean }>({
  id: 'projectile', lab: 'mechanics', name: 'Projectile Motion', blurb: 'Fire a launcher and compare the path with the equations of motion.', startPaused: true,
  params: [
    { key: 'v0', label: 'Initial speed', type: 'range', unit: 'm/s', min: 1, max: 60, step: 0.1, reset: true },
    { key: 'angle', label: 'Launch angle', type: 'range', unit: '°', min: 0, max: 90, step: 0.5, reset: true },
    { key: 'g', label: 'Gravitational acceleration', type: 'range', unit: 'm/s²', min: 1, max: 25, step: 0.01, reset: true },
    { key: 'h0', label: 'Initial height', type: 'range', unit: 'm', min: 0, max: 50, step: 0.5, reset: true },
    { key: 'target', label: 'Target distance', type: 'range', unit: 'm', min: 5, max: 150, step: 1 },
  ],
  defaults: { v0: 20, angle: 45, g: 9.81, h0: 2, target: 60 },
  view: { target: [0, 2.6, 0], distance: 24, yaw: 0.2, pitch: 0.2, max: 70 },
  clock: { dt: 0.004, rate: 1, unit: 's' },
  scaleNote: 'The scene rescales to fit the flight; use the floor distance markers. Motion is drag-free.',
  actions: [{ id: 'launch', label: 'Fire', primary: true, run: (s) => { s.t = 0; s.fired = true; } }],
  init: () => ({ t: 0, fired: false }),
  step: (s, p, dt) => { if (s.fired) s.t = Math.min(solve(p).flight, s.t + dt); },
  measure: (s, p) => {
    const k = solve(p), n = k.at(s.t), v = Math.hypot(n.vx, n.vy);
    return [
      { label: 'Flight time', value: q(k.flight, 's', 4), raw: k.flight }, { label: 'Maximum height', value: q(k.maxHeight, 'm', 4), raw: k.maxHeight }, { label: 'Horizontal range', value: q(k.range, 'm', 4), raw: k.range, tone: 'good' },
      { label: 'Time now', value: q(s.t, 's') }, { label: 'Position (x, y)', value: `${n.x.toFixed(2)}, ${Math.max(0, n.y).toFixed(2)} m` },
      { label: 'Current velocity', value: q(v, 'm/s', 4), raw: v }, { label: 'Velocity x / y', value: `${n.vx.toFixed(2)} / ${n.vy.toFixed(2)} m/s` },
      { label: 'Miss distance to target', value: q(k.range - p.target, 'm') },
    ];
  },
  draw: (s, p, g) => {
    g.studio(); g.tint = [1, 0.62, 0.28]; g.floor(0, 34, [0.022, 0.024, 0.036], [0.25, 0.28, 0.58]);
    const k = solve(p), m = scaleOf(p), x0 = -10;
    const W = (x: number, y: number): V3 => [x0 + x / m, y / m + 0.18, 0];
    const th = p.angle * DEG, base = W(0, p.h0);
    if (p.h0 > 0) { g.box([x0, p.h0 / m / 2, 0], [1.1, Math.max(0.05, p.h0 / m), 1.4], { color: [0.12, 0.14, 0.2], metal: 0.7, rough: 0.45, surface: SURF.brushed }); }
    g.shadow([x0, 0.012, 0], 1.2);
    g.cylinder([base[0] - Math.cos(th) * 0.3, base[1] - Math.sin(th) * 0.3, 0], [base[0] + Math.cos(th) * 0.9, base[1] + Math.sin(th) * 0.9, 0], 0.24, { color: [0.55, 0.58, 0.66], metal: 0.9, rough: 0.28 }, { id: 'launcher' });
    g.sphere([base[0], base[1], 0], 0.34, { color: [0.9, 0.55, 0.2], metal: 0.6, rough: 0.35 });
    const pts: V3[] = [];
    for (let i = 0; i <= 90; i++) { const n = k.at((k.flight * i) / 90); pts.push(W(n.x, n.y)); }
    for (let i = 1; i < pts.length; i += 2) g.line(pts[i - 1], pts[i], [0.55, 0.75, 1], 1.4, 0.65);
    if (s.fired) { const trail: V3[] = []; for (let i = 0; i <= 80; i++) { const n = k.at((s.t * i) / 80); trail.push(W(n.x, n.y)); } g.polyline(trail, [1, 0.7, 0.3], 3, 0.95, true); }
    const n = k.at(s.t), pos = W(n.x, Math.max(0, n.y));
    g.sphere(pos, 0.24, { color: [1, 0.55, 0.16], metal: 0.4, rough: 0.25, emissive: 0.25 }, { id: 'ball', pick: 0.5 });
    g.shadow([pos[0], 0.015, 0], 0.35, clamp(1 - pos[1] / 8, 0.1, 0.7));
    if (s.fired && s.t < k.flight) { const sc = 3 / Math.max(p.v0, 10); g.arrow(pos, [pos[0] + n.vx * sc, pos[1] + n.vy * sc, 0], [0.35, 0.9, 1], 0.035, 'v'); g.arrow(pos, [pos[0] + n.vx * sc, pos[1], 0], [0.55, 0.65, 1], 0.018); g.arrow(pos, [pos[0], pos[1] + n.vy * sc, 0], [0.8, 0.6, 1], 0.018); }
    const apex = k.at(Math.min(k.apexT, k.flight)), A = W(apex.x, apex.y);
    g.dashed(A, [A[0], 0, 0], [0.6, 0.75, 1], 0.25); g.label([A[0], A[1] + 0.55, 0], `peak ${fmt(k.maxHeight)} m`, 'measure');
    g.measureLine([x0, 0.04, 1.6], [x0 + k.range / m, 0.04, 1.6], `range ${fmt(k.range)} m`);
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((v) => v / m >= 1.8) ?? 1000;
    for (let d = 0; d / m <= 22; d += step) { g.line([x0 + d / m, 0.02, -1.9], [x0 + d / m, 0.02, -1.4], [1, 0.75, 0.45], 1.4, 0.8); g.label([x0 + d / m, 0.05, -2.4], `${d} m`, 'dim'); }
    const tx = x0 + p.target / m;
    if (tx < 14) { for (const r of [0.85, 0.5, 0.16]) g.circle([tx, 0.03, 0], r, [0.35, 1, 0.7], 2, 0.85); g.label([tx, 1.1, 0], `target ${p.target} m`, 'name'); }
  },
  inspect: (id, s, p) => { const k = solve(p), n = k.at(s.t); return id === 'ball' ? { title: 'Projectile', rows: [{ label: 'Height', value: q(Math.max(0, n.y), 'm') }, { label: 'Horizontal distance', value: q(n.x, 'm') }, { label: 'Speed', value: q(Math.hypot(n.vx, n.vy), 'm/s') }, { label: 'Acceleration', value: `${p.g} m/s² downward` }] } : { title: 'Launcher', rows: [{ label: 'Muzzle speed', value: q(p.v0, 'm/s') }, { label: 'Elevation', value: q(p.angle, '°') }, { label: 'Initial height', value: q(p.h0, 'm') }] }; },
  chart: (s, p) => { const k = solve(p), pts: [number, number][] = []; for (let i = 0; i <= 60; i++) { const n = k.at((k.flight * i) / 60); pts.push([n.x, Math.max(0, n.y)]); } const n = k.at(s.t); return { title: 'Trajectory y(x)', x: 'x (m)', y: 'y (m)', series: [{ name: 'path', pts }], marker: [n.x, Math.max(0, n.y)] }; },
  equations: [
    { title: 'Position', tex: 'x(t)=v_0\\cos\\theta\;t,\\qquad y(t)=h_0+v_0\\sin\\theta\;t-\\tfrac12 g t^2', vars: [['v_0', 'launch speed', 'm/s'], ['\\theta', 'launch angle', '°'], ['g', 'gravitational acceleration', 'm/s²'], ['h_0', 'launch height', 'm']] },
    { title: 'Flight time and range', tex: 't_f=\\dfrac{v_0\\sin\\theta+\\sqrt{v_0^2\\sin^2\\theta+2gh_0}}{g},\\qquad R=v_0\\cos\\theta\;t_f', vars: [['t_f', 'time to reach the ground', 's'], ['R', 'horizontal range', 'm']] },
  ],
  assumptions: ['No air resistance or wind.', 'Uniform gravity and flat ground.', 'The projectile is a point; spin is ignored.'],
  learn: {
    observe: 'A parabola: steady horizontal motion combined with accelerating vertical motion.', law: 'Newton’s second law with a constant downward force, mg.',
    variables: 'Speed raises range quadratically from ground level. Angle trades height against distance. Weaker gravity stretches the whole flight. Mass cancels out.',
    why: 'No horizontal force acts, so the horizontal velocity never changes. Gravity changes only the vertical component, by g every second.',
    world: 'Basketball shots, water fountains and ski jumps follow this model, with air resistance bending real paths short of the ideal.',
  },
  whatIfs: [
    { label: 'What if you were on the Moon?', note: 'About six times the flight time.', apply: () => ({ g: 1.62 }) },
    { label: 'What if the launch speed doubled?', note: 'Roughly four times the range from low heights.', apply: (p) => ({ v0: Math.min(60, p.v0 * 2) }) },
    { label: 'What if the angle were 30° instead?', note: 'Flatter, quicker flight.', apply: () => ({ angle: 30 }) },
    { label: 'What if you launched from 20 m higher?', note: 'The best angle drops below 45°.', apply: (p) => ({ h0: Math.min(50, p.h0 + 20) }) },
  ],
  challenge: { title: 'Hit the target', prompt: 'Set the target to at least 40 m, then fire so the projectile lands within 0.75 m of it.',
    check: (s, p) => { const k = solve(p), miss = k.range - p.target, landed = s.fired && s.t >= k.flight - 1e-6; return { pass: landed && p.target >= 40 && Math.abs(miss) <= 0.75, status: p.target < 40 ? 'Move the target to 40 m or more.' : landed ? `Landed ${Math.abs(miss).toFixed(2)} m ${miss > 0 ? 'beyond' : 'short of'} the target` : 'Press Fire and let it land.' }; } },
});
