import { defineExperiment } from '../../../engine/simulation/types';
import { NSystem, createSystem, makeBody, stepSystem, diagnostics } from '../physics/nbody';
import { G_AU } from '../../../data/constants';
import { star, PALETTE, PLANET_MATS, pushTrail } from './shared';
import { fmt, q } from '../../../utils/format';
import { V3, clamp } from '../../../engine/math/vec';
import { rng } from '../../../engine/math/rng';

export interface BodySpec { id: string; name: string; mass: number; x: number; y: number; vx: number; vy: number }
const B = (i: number, mass: number, x: number, y: number, vx: number, vy: number): BodySpec => ({ id: 'n' + i, name: 'Body ' + String.fromCharCode(65 + (i % 26)), mass, x, y, vx, vy });
const K = Math.sqrt(G_AU); // converts G = 1 initial conditions (AU, M☉) into AU/yr
export function preset(name: string): BodySpec[] {
  if (name === 'figure8') {
    // Chenciner–Montgomery figure-eight (G = 1, unit masses).
    const x = 0.97000436, y = -0.24308753, vx = -0.93240737, vy = -0.86473146, s = 2, v = K / Math.sqrt(s);
    return [B(0, 1, x * s, y * s, (-vx / 2) * v, (-vy / 2) * v), B(1, 1, -x * s, -y * s, (-vx / 2) * v, (-vy / 2) * v), B(2, 1, 0, 0, vx * v, vy * v)];
  }
  if (name === 'pythagorean') return [B(0, 3, 1, 3, 0, 0), B(1, 4, -2, -1, 0, 0), B(2, 5, 1, -1, 0, 0)];
  if (name === 'binary') {
    const v = 0.5 * Math.sqrt((G_AU * 2) / 1);       // two 1 M☉ stars 1 AU apart
    const w = Math.sqrt((G_AU * 2) / 3.5);            // light planet far outside the pair
    return [B(0, 1, -0.5, 0, 0, -v), B(1, 1, 0.5, 0, 0, v), B(2, 0.001, 3.5, 0, 0, w)];
  }
  if (name === 'cluster') {
    const r = rng(11), out: BodySpec[] = [];
    for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, d = 0.6 + r() * 3, m = 0.1 + r() * 0.7, v = 0.55 * Math.sqrt((G_AU * 2) / d); out.push(B(i, +m.toFixed(2), +(d * Math.cos(a)).toFixed(2), +(d * Math.sin(a)).toFixed(2), +(-v * Math.sin(a)).toFixed(2), +(v * Math.cos(a)).toFixed(2))); }
    const M = out.reduce((s, b) => s + b.mass, 0);
    for (const k of ['vx', 'vy', 'x', 'y'] as const) { const mean = out.reduce((s, b) => s + b[k] * b.mass, 0) / M; out.forEach((b) => (b[k] = +(b[k] - mean).toFixed(3))); }
    return out;
  }
  // Lagrange's equilateral solution: three equal masses on a common circle.
  const R = 1.6, side = R * Math.sqrt(3), w = Math.sqrt((G_AU * 3) / side ** 3);
  return [0, 1, 2].map((i) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / 3; return B(i, 1, R * Math.cos(a), R * Math.sin(a), -w * R * Math.sin(a), w * R * Math.cos(a)); });
}
interface State { sys: NSystem; trails: V3[][]; e0: number; ids: string[] }
const SCALE = 2.4;
let serial = 50;
export const nbody = defineExperiment<State>({
  id: 'nbody', lab: 'gravity', name: 'N-Body Playground', blurb: 'Place bodies, set velocities and watch mutual gravity unfold, including chaos.', startPaused: true,
  params: [
    { key: 'preset', label: 'Starting arrangement', type: 'select', reset: true, expand: (v) => ({ bodies: preset(v), collisions: v !== 'pythagorean' }), options: [{ value: 'binary', label: 'Binary star with planet' }, { value: 'figure8', label: 'Figure-eight orbit' }, { value: 'lagrange', label: 'Lagrange triangle' }, { value: 'pythagorean', label: 'Pythagorean three-body (chaotic)' }, { value: 'cluster', label: 'Nine-body cluster' }] },
    { key: 'bodies', label: 'Bodies (initial conditions)', type: 'list', reset: true, itemName: 'body', minItems: 1, maxItems: 24,
      fields: [{ key: 'mass', label: 'Mass', unit: 'M☉', min: 0.001, max: 20, step: 0.001 }, { key: 'x', label: 'x', unit: 'AU', min: -12, max: 12, step: 0.05 }, { key: 'y', label: 'y', unit: 'AU', min: -12, max: 12, step: 0.05 }, { key: 'vx', label: 'Velocity x', unit: 'AU/yr', min: -20, max: 20, step: 0.05 }, { key: 'vy', label: 'Velocity y', unit: 'AU/yr', min: -20, max: 20, step: 0.05 }],
      adders: [{ label: 'Add body', make: (p) => { const n = serial++, i = p.bodies.length, a = i * 2.39996, d = 2.6 + (i % 4) * 0.5, M = (p.bodies as BodySpec[]).reduce((s, b) => s + b.mass, 0.2), v = Math.sqrt((G_AU * M) / d); return { id: 'n' + n, name: 'Body ' + (i + 1), mass: 0.2, x: +(d * Math.cos(a)).toFixed(2), y: +(d * Math.sin(a)).toFixed(2), vx: +(-v * Math.sin(a)).toFixed(2), vy: +(v * Math.cos(a)).toFixed(2) }; } }] },
    { key: 'dt', label: 'Base timestep', type: 'range', unit: 'yr', min: 0.0001, max: 0.02, step: 0.0001, log: true },
    { key: 'adaptive', label: 'Subdivide close encounters', type: 'toggle', hint: 'Turn off to see how a coarse timestep creates false results.' },
    { key: 'softening', label: 'Softening length', type: 'range', unit: 'AU', min: 0.001, max: 0.2, step: 0.001, log: true },
    { key: 'collisions', label: 'Merge on collision', type: 'toggle' }, { key: 'trails', label: 'Trails', type: 'toggle' },
  ],
  defaults: { preset: 'binary', bodies: preset('binary'), dt: 0.001, adaptive: true, softening: 0.005, collisions: true, trails: true },
  view: { target: [0, 0, 0], distance: 22, yaw: 0, pitch: 1.05 },
  clock: { dt: (p) => p.dt, rate: 0.35, unit: 'yr', format: (t) => `${t.toFixed(2)} yr` },
  scaleNote: '1 AU = 2.4 scene units; body sizes enlarged. Drag bodies while the clock reads 0 to set up the experiment.',
  init: (p) => {
    const bodies = (p.bodies as BodySpec[]).map((b) => makeBody({ id: b.id, m: b.mass, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: 0.035 * Math.cbrt(Math.max(b.mass, 0.01)) }));
    const sys = createSystem(bodies, { softening: p.softening, collisions: p.collisions, adaptive: p.adaptive });
    return { sys, trails: bodies.map(() => []), e0: diagnostics(sys).energy, ids: bodies.map((b) => b.id) };
  },
  update: (s, p) => { Object.assign(s.sys, { softening: p.softening, collisions: p.collisions, adaptive: p.adaptive }); s.e0 = diagnostics(s.sys).energy; },
  step: (s, _p, dt) => {
    stepSystem(s.sys, dt);
    s.sys.bodies.forEach((b, i) => { if (b.alive) pushTrail(s.trails[i], [b.x * SCALE, 0, -b.y * SCALE], 700, 0.06); });
  },
  measure: (s, _p, t) => {
    const d = diagnostics(s.sys), far = Math.max(0, ...s.sys.bodies.filter((b) => b.alive).map((b) => Math.hypot(b.x - d.com[0], b.y - d.com[1])));
    const drift = Math.abs((d.energy - s.e0) / (Math.abs(s.e0) || 1)) * 100;
    return [
      { label: 'Elapsed time', value: q(t, 'yr') }, { label: 'Bodies', value: String(d.count), raw: d.count }, { label: 'Mergers', value: String(s.sys.merges), raw: s.sys.merges },
      { label: 'Total energy', value: q(d.energy, 'M☉·AU²/yr²', 4), raw: d.energy },
      { label: 'Energy drift', value: q(drift, '%', 2), raw: drift, tone: s.sys.merges ? 'warn' : drift > 1 ? 'bad' : 'good' },
      { label: 'Total momentum |p|', value: q(Math.hypot(d.px, d.py), 'M☉·AU/yr', 3) }, { label: 'Angular momentum', value: q(d.L, 'M☉·AU²/yr', 4) },
      { label: 'Farthest body from centre of mass', value: q(far, 'AU'), raw: far }, { label: 'Substeps per step', value: String(s.sys.substeps) },
      ...(s.sys.merges ? [{ label: 'Note', value: 'Mergers are inelastic, so kinetic energy is not conserved' }] : []),
      ...(s.sys.unstable ? [{ label: 'Status', value: 'Integration halted: values left the safe range. Reset to continue.', tone: 'bad' as const }] : []),
    ];
  },
  draw: (s, p, g, c) => {
    g.sun([0.4, 0.8, 0.4], [1.2, 1.15, 1.1]); g.grid(12, 1, -0.9, [0.2, 0.34, 0.75], 0.13);
    let lit = 0;
    s.sys.bodies.forEach((b, i) => {
      if (!b.alive) return;
      const spec = (p.bodies as BodySpec[])[i], pos: V3 = [b.x * SCALE, 0, -b.y * SCALE], col = PALETTE[i % PALETTE.length];
      const r = clamp(0.34 * Math.cbrt(b.m), 0.13, 1.0);
      if (b.m >= 0.08) { star(g, pos, r, c.time, { id: b.id, drag: c.simTime === 0 }, b.m < 0.5 ? 1 : 0); if (lit++ < 1) g.point(pos, [0.9, 0.8, 0.65]); }
      else g.sphere(pos, r, { ...PLANET_MATS[i % PLANET_MATS.length], seed: i }, { id: b.id, drag: c.simTime === 0 });
      g.circle(pos, r * 1.35, col, c.selected === b.id ? 2.2 : 1, c.selected === b.id ? 1 : 0.55);
      g.label([pos[0], r + 0.35, pos[2]], `${spec?.name ?? b.id} · ${fmt(b.m, 2)} M☉`, 'name');
      if (c.simTime === 0) g.arrow(pos, [pos[0] + b.vx * SCALE * 0.17, 0, pos[2] - b.vy * SCALE * 0.17], col, 0.03);
      if (p.trails) g.polyline(s.trails[i], col, 1.6, 0.8, true, true);
    });
    const d = diagnostics(s.sys), m: V3 = [d.com[0] * SCALE, 0, -d.com[1] * SCALE];
    g.line([m[0] - 0.22, 0, m[2]], [m[0] + 0.22, 0, m[2]], [1, 1, 1], 1.5); g.line([m[0], 0, m[2] - 0.22], [m[0], 0, m[2] + 0.22], [1, 1, 1], 1.5);
    g.label([m[0], -0.35, m[2]], 'centre of mass', 'dim');
  },
  drag: { plane: 'xz', move: (id, pt, _s, p, set, t) => { if (t > 0) return; set({ bodies: (p.bodies as BodySpec[]).map((b) => (b.id === id ? { ...b, x: +clamp(pt[0] / SCALE, -12, 12).toFixed(2), y: +clamp(-pt[2] / SCALE, -12, 12).toFixed(2) } : b)) }); } },
  inspect: (id, s, p) => {
    const i = s.ids.indexOf(id), b = s.sys.bodies[i], spec = (p.bodies as BodySpec[])[i];
    if (!b) return null;
    if (!b.alive) return { title: spec.name, rows: [{ label: 'State', value: 'Merged into a larger body' }] };
    const [ax, ay] = [0, 1].map((k) => s.sys.bodies.reduce((sum, o) => { if (o === b || !o.alive) return sum; const dx = o.x - b.x, dy = o.y - b.y, d = Math.sqrt(dx * dx + dy * dy + s.sys.softening ** 2); return sum + (G_AU * o.m * (k ? dy : dx)) / d ** 3; }, 0));
    return { title: spec.name, rows: [{ label: 'Mass', value: q(b.m, 'M☉') }, { label: 'Position (x, y)', value: `${fmt(b.x)}, ${fmt(b.y)} AU` }, { label: 'Speed', value: q(Math.hypot(b.vx, b.vy), 'AU/yr') }, { label: 'Acceleration', value: q(Math.hypot(ax, ay), 'AU/yr²') }] };
  },
  equations: [
    { title: 'N-body equations of motion', tex: '\\ddot{\\mathbf r}_i = G\\sum_{j\\ne i} m_j\\dfrac{\\mathbf r_{j}-\\mathbf r_i}{\\left(r_{ij}^2+\\varepsilon^2\\right)^{3/2}}', vars: [['G', '4π²', 'AU³ M☉⁻¹ yr⁻²'], ['r_{ij}', 'separation of bodies i and j', 'AU'], ['\\varepsilon', 'softening length', 'AU']] },
    { title: 'Conserved energy (no mergers)', tex: 'E=\\sum_i \\tfrac12 m_i v_i^2-\\sum_{i<j}\\dfrac{G m_i m_j}{\\sqrt{r_{ij}^2+\\varepsilon^2}}', vars: [['E', 'total energy; its drift measures numerical error', 'M☉ AU²/yr²']] },
  ],
  assumptions: ['Motion is confined to a plane.', 'Velocity-Verlet integration; substeps up to 256× during close encounters when enabled.', 'Softening prevents infinite forces at near-zero separation, which slightly weakens very close interactions.', 'Chaotic setups amplify tiny numerical differences: long-term trajectories are not predictable in detail.'],
  learn: {
    observe: 'Several bodies attracting each other at once. Some arrangements repeat, others fling a member out.',
    law: 'Newton’s law of gravitation summed over every pair, integrated step by step. Momentum, angular momentum and energy are conserved.',
    variables: 'Initial positions, velocities and masses decide the outcome. Timestep and softening affect accuracy rather than the physics.',
    why: 'With three or more bodies there is generally no closed-form solution. Close passes exchange energy sharply, and small differences grow quickly.',
    world: 'Star clusters eject members this way, and mission planners use the same integration to fly spacecraft past planets.',
  },
  whatIfs: [
    { label: 'What if the first body were 20 % heavier?', note: 'Compare how quickly the paths diverge.', apply: (p) => ({ bodies: p.bodies.map((b: BodySpec, i: number) => (i === 0 ? { ...b, mass: +(b.mass * 1.2).toFixed(3) } : b)) }) },
    { label: 'What if one body started 0.05 AU away?', note: 'A test of sensitivity to initial conditions.', apply: (p) => ({ bodies: p.bodies.map((b: BodySpec, i: number) => (i === 0 ? { ...b, x: +(b.x + 0.05).toFixed(3) } : b)) }) },
    { label: 'What if the timestep were 20× coarser?', note: 'Numerical error, not new physics.', apply: (p) => ({ dt: Math.min(0.02, p.dt * 20), adaptive: false }) },
  ],
  challenge: { title: 'Hold a cluster together', prompt: 'Run at least four bodies for 10 years with no mergers and nobody farther than 15 AU from the centre of mass.',
    check: (s, _p, t) => {
      const d = diagnostics(s.sys), far = Math.max(0, ...s.sys.bodies.filter((b) => b.alive).map((b) => Math.hypot(b.x - d.com[0], b.y - d.com[1])));
      return { pass: d.count >= 4 && s.sys.merges === 0 && far <= 15 && t >= 10 && !s.sys.unstable, status: `${d.count} bodies, ${s.sys.merges} merger(s), farthest ${far.toFixed(1)} AU, ${Math.min(10, t).toFixed(1)} / 10 yr` };
    } },
});
