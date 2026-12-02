import { defineExperiment, Params } from '../../../engine/simulation/types';
import { dipoleFlux, inducedEmf, solenoidAxis, loopsField } from '../physics/em';
import { MU0 } from '../../../data/constants';
import { Scene } from '../../../engine/renderer/scene';
import { V3, clamp, norm } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

const U = 20; // scene units per metre
const lab = (g: Scene) => { g.studio(); g.tint = [0.28, 0.6, 1]; g.floor(-5, 30, [0.012, 0.02, 0.042], [0.11, 0.29, 0.68]); };
const copper = { color: [0.86, 0.46, 0.18] as V3, metal: 0.95, rough: 0.25 };
interface Ind { t: number; phase: number; z: number; v: number; emf: number; peak: number; hist: [number, number][]; held: boolean; idle: number }
export const inductionExp = defineExperiment<Ind>({
  id: 'induction', lab: 'electricity', name: 'Electromagnetic Induction', blurb: 'Move a magnet through a coil and watch Faraday’s and Lenz’s laws.',
  params: [
    { key: 'motion', label: 'Magnet motion', type: 'select', reset: true, options: [{ value: 'auto', label: 'Oscillate' }, { value: 'hand', label: 'Move by hand (drag)' }] },
    { key: 'freq', label: 'Oscillation frequency', type: 'range', unit: 'Hz', min: 0.1, max: 4, step: 0.05, when: (p) => p.motion === 'auto' }, { key: 'amp', label: 'Travel amplitude', type: 'range', unit: 'm', min: 0.02, max: 0.3, step: 0.01, when: (p) => p.motion === 'auto' },
    { key: 'N', label: 'Coil turns', type: 'range', unit: '', min: 1, max: 2000, step: 1 }, { key: 'a', label: 'Coil radius', type: 'range', unit: 'm', min: 0.02, max: 0.12, step: 0.005 },
    { key: 'm', label: 'Magnet dipole moment', type: 'range', unit: 'A·m²', min: -20, max: 20, step: 0.5, hint: 'Negative values flip the magnet.' }, { key: 'R', label: 'Circuit resistance', type: 'range', unit: 'Ω', min: 1, max: 200, step: 1 },
  ],
  defaults: { motion: 'auto', freq: 0.6, amp: 0.2, N: 200, a: 0.06, m: 5, R: 20 },
  view: { target: [0, -0.2, 0], distance: 19, yaw: 0.28, pitch: 0.2 },
  clock: { dt: 0.001, rate: 1, unit: 's' },
  scaleNote: '1 m = 20 scene units. The magnet is modelled as a point dipole on the coil axis.',
  init: (p) => ({ t: 0, phase: 0, z: p.motion === 'auto' ? -p.amp : -0.22, v: 0, emf: 0, peak: 0, hist: [[0, 0]], held: false, idle: 0 }),
  update: (s) => { s.peak = 0; },
  step: (s, p, dt) => {
    s.t += dt;
    if (p.motion === 'auto') { s.phase += 2 * Math.PI * p.freq * dt; s.z = -p.amp * Math.cos(s.phase); s.v = p.amp * 2 * Math.PI * p.freq * Math.sin(s.phase); }
    else { s.idle += dt; if (s.idle > 0.08) s.v *= Math.exp(-dt * 40); }
    s.emf = inducedEmf(p.N, p.m, p.a, s.z, s.v); s.peak = Math.max(s.peak, Math.abs(s.emf));
    const last = s.hist[s.hist.length - 1]; if (s.t - last[0] >= 0.02) { s.hist.push([s.t, s.emf]); if (s.hist.length > 250) s.hist.shift(); }
  },
  measure: (s, p) => {
    const flux = dipoleFlux(p.m, p.a, s.z), I = s.emf / p.R;
    return [
      { label: 'Induced EMF', value: q(s.emf, 'V', 4), raw: s.emf, tone: 'good' }, { label: 'Peak |EMF| since last change', value: q(s.peak, 'V', 4), raw: s.peak }, { label: 'Induced current', value: q(I * 1000, 'mA'), raw: I },
      { label: 'Flux through one turn', value: q(flux * 1e6, 'µWb', 4), raw: flux }, { label: 'Flux linkage NΦ', value: q(p.N * flux * 1000, 'mWb') }, { label: 'Magnet position from coil', value: q(s.z, 'm'), raw: s.z }, { label: 'Magnet speed', value: q(s.v, 'm/s'), raw: s.v },
      { label: 'Power dissipated', value: q(I * I * p.R * 1000, 'mW') }, { label: 'Coil’s response (Lenz)', value: Math.abs(s.emf) < 1e-4 ? 'None' : s.z * s.v < 0 ? 'Repels the approaching magnet' : 'Attracts the departing magnet' },
    ];
  },
  draw: (s, p, g, c) => {
    lab(g);
    const R = p.a * U, x = s.z * U, turns = Math.min(22, Math.max(1, Math.round(p.N / 30) + 1));
    for (let i = 0; i < turns; i++) g.torus([(i - (turns - 1) / 2) * 0.11, 0, 0], R, copper, [0, 0, Math.PI / 2]);
    g.pick('coil', [0, R, 0], 0.7); g.label([0, R + 0.65, 0], `${p.N} turns`, 'name');
    const north = p.m >= 0 ? 1 : -1;
    for (const side of [1, -1]) g.cylinder([x, 0, 0], [x + side * 0.85, 0, 0], 0.36, { color: side === north ? [0.9, 0.12, 0.1] : [0.1, 0.3, 0.85], metal: 0.55, rough: 0.28 }, side === 1 ? { id: 'magnet', drag: p.motion === 'hand', pick: 1.2 } : undefined);
    g.pick('magnet', [x, 0, 0], 1, p.motion === 'hand');
    g.label([x + north * 0.7, 0.75, 0], 'N', 'name'); g.label([x - north * 0.7, 0.75, 0], 'S', 'name');
    // Dipole field lines r = r0 sin²θ, rotated about the magnet axis.
    for (const r0 of [1.8, 3.2, 5.2]) for (let k = 0; k < 6; k++) {
      const phi = (k / 6) * Math.PI * 2 + 0.3, pts: V3[] = [];
      for (let i = 0; i <= 60; i++) { const th = 0.16 + (i / 60) * (Math.PI - 0.32), r = r0 * Math.sin(th) ** 2 * Math.min(1, 0.35 + Math.abs(p.m) / 8); pts.push([x + r * Math.cos(th), r * Math.sin(th) * Math.cos(phi), r * Math.sin(th) * Math.sin(phi)]); }
      g.polyline(pts, [0.35, 0.6, 1], 1.1, 0.32, true);
    }
    // Wires to the galvanometer and moving current markers.
    const path: V3[] = [[-0.9, -R, 0], [-0.9, -4, 0], [-2, -4, 2.4], [2, -4, 2.4], [0.9, -4, 0], [0.9, -R, 0]];
    for (let i = 1; i < path.length; i++) g.cylinder(path[i - 1], path[i], 0.055, copper);
    const I = s.emf / p.R;
    if (Math.abs(I) > 1e-5) {
      const n = 26, speed = clamp(I * 25, -4, 4);
      for (let k = 0; k < n; k++) { const a = ((k / n) * Math.PI * 2 + c.time * speed) % (Math.PI * 2); g.sprite([0, R * Math.cos(a), R * Math.sin(a)], [0.35, 0.95, 1], 0.16 + Math.min(0.2, Math.abs(I) * 2), 0.9); }
      // Induced dipole along the axis (from the sign of the current).
      const dir = Math.sign(s.emf); g.arrow([0, 0, R + 0.5], [dir * 1.8, 0, R + 0.5], [0.5, 1, 0.6], 0.05, 'induced B');
    }
    g.box([0, -3.95, 3.2], [3.4, 0.6, 1.9], { color: [0.7, 0.74, 0.84], metal: 0.3, rough: 0.35 }, { id: 'meter' });
    const ang = clamp(I / 0.05, -1, 1) * 1.05; g.line([0, -3.62, 3.9], [Math.sin(ang) * 1.35, -3.62, 3.9 - Math.cos(ang) * 1.35], [0.95, 0.1, 0.08], 3.5);
    for (let k = -3; k <= 3; k++) { const a = (k / 3) * 1.05; g.line([Math.sin(a) * 1.35, -3.62, 3.9 - Math.cos(a) * 1.35], [Math.sin(a) * 1.55, -3.62, 3.9 - Math.cos(a) * 1.55], [0.05, 0.1, 0.2], 2); }
    g.label([0, -3, 4.2], `galvanometer ${fmt(I * 1000)} mA (full scale ±50)`, 'measure');
  },
  drag: { plane: 'xy', start: (_id, s) => { s.held = true; }, move: (_id, pt, s, p, _set, t) => { if (p.motion !== 'hand') return; const z = clamp(pt[0] / U, -0.35, 0.35), dt = Math.max(0.016, t - ((s as any).lt ?? t - 0.016)); const v = clamp((z - s.z) / dt, -3, 3); s.v = s.v * 0.4 + v * 0.6; s.z = z; s.idle = 0; (s as any).lt = t; s.emf = inducedEmf(p.N, p.m, p.a, s.z, s.v); s.peak = Math.max(s.peak, Math.abs(s.emf)); } },
  inspect: (id, s, p) => id === 'magnet' ? { title: 'Bar magnet (dipole model)', rows: [{ label: 'Dipole moment', value: q(p.m, 'A·m²') }, { label: 'Position', value: q(s.z, 'm') }, { label: 'Axial field at coil centre', value: q(((MU0 * p.m) / (2 * Math.PI * Math.max(Math.abs(s.z), 0.02) ** 3)) * 1000, 'mT') }] } : { title: id === 'coil' ? 'Pick-up coil' : 'Galvanometer', rows: [{ label: 'Turns', value: String(p.N) }, { label: 'Radius', value: q(p.a, 'm') }, { label: 'Current', value: q((s.emf / p.R) * 1000, 'mA') }] },
  chart: (s) => ({ title: 'Induced EMF against time', x: 't (s)', y: 'EMF (V)', series: [{ name: 'EMF', pts: s.hist }], marker: [s.t, s.emf] }),
  equations: [{ title: 'Faraday’s law', tex: '\\mathcal E=-N\\dfrac{d\\Phi}{dt}', vars: [['\\mathcal E', 'induced EMF', 'V'], ['N', 'turns', '—'], ['\\Phi', 'flux through one turn', 'Wb']] }, { title: 'Flux from a coaxial dipole', tex: '\\Phi(z)=\\dfrac{\\mu_0 m a^2}{2\\,(a^2+z^2)^{3/2}}', vars: [['m', 'dipole moment', 'A·m²'], ['a', 'coil radius', 'm'], ['z', 'axial distance', 'm']] }],
  assumptions: ['Point-dipole magnet moving along the coil axis; all turns at the same position.', 'Coil self-inductance and the back-force on the magnet are neglected.', 'Field-line and current-marker drawing is schematic.'],
  learn: { observe: 'Voltage appears only while the magnet moves, and reverses as it passes through.', law: 'Faraday’s law; the minus sign is Lenz’s law.', variables: 'More turns, a stronger magnet or faster motion raise the EMF. A resting magnet gives zero.', why: 'A changing flux creates a circulating electric field that drives current opposing the change.', world: 'Power station generators, induction hobs and wireless chargers all work this way.' },
  whatIfs: [{ label: 'What if the magnet moved twice as fast?', note: 'Peak EMF doubles.', apply: (p) => ({ freq: Math.min(4, p.freq * 2) }) }, { label: 'What if the coil had twice the turns?', note: 'Twice the EMF.', apply: (p) => ({ N: Math.min(2000, p.N * 2) }) }, { label: 'What if the magnet were flipped?', note: 'Every sign reverses.', apply: (p) => ({ m: -p.m }) }],
  challenge: { title: 'Generate half a volt', prompt: 'Produce a peak EMF of at least 0.50 V.', check: (s) => ({ pass: s.peak >= 0.5, status: `Peak so far ${s.peak.toFixed(3)} V` }) },
});

// ───────────────────────── Electromagnet
const L = 0.4;
const lineCache = new Map<string, V3[][]>();
function solenoidLines(R: number, sign: number) {
  const key = `${R}|${sign}`;
  let out = lineCache.get(key);
  if (!out) {
    out = [];
    for (const yy of [-0.78, -0.5, -0.2, 0.2, 0.5, 0.78]) for (const plane of [0, 1]) {
      const start: V3 = plane === 0 ? [0, yy * R, 0] : [0, 0, yy * R];
      const half: V3[][] = [[], []];
      for (const [k, dir] of [[0, 1], [1, -1]]) {
        let p: V3 = [...start] as V3;
        for (let i = 0; i < 150; i++) {
          const b = norm(loopsField(p, 16, 1, L, R, 20)), mid: V3 = [p[0] + b[0] * dir * 0.008, p[1] + b[1] * dir * 0.008, p[2] + b[2] * dir * 0.008], m = norm(loopsField(mid, 16, 1, L, R, 20));
          p = [p[0] + m[0] * dir * 0.016, p[1] + m[1] * dir * 0.016, p[2] + m[2] * dir * 0.016]; half[k].push([p[0] * U, p[1] * U, p[2] * U]);
          if (Math.hypot(...p) > 0.62) break;
        }
      }
      const line = [...half[1].reverse(), [start[0] * U, start[1] * U, start[2] * U] as V3, ...half[0]];
      out.push(sign >= 0 ? line : line.reverse());
    }
    lineCache.set(key, out);
  }
  return out;
}
export const electromagnetExp = defineExperiment<{ t: number }>({
  id: 'electromagnet', lab: 'electricity', name: 'Electromagnet', blurb: 'Wind a solenoid and map the magnetic field it produces.',
  params: [
    { key: 'I', label: 'Current', type: 'range', unit: 'A', min: -20, max: 20, step: 0.1 }, { key: 'N', label: 'Turns', type: 'range', unit: '', min: 10, max: 2000, step: 10 },
    { key: 'R', label: 'Coil radius', type: 'range', unit: 'm', min: 0.03, max: 0.12, step: 0.01 }, { key: 'z', label: 'Sensor position on axis', type: 'range', unit: 'm', min: -0.5, max: 0.5, step: 0.005, hint: 'Drag the sensor.' },
  ],
  defaults: { I: 4, N: 400, R: 0.07, z: 0 },
  view: { target: [0, 0, 0], distance: 19, yaw: 0.35, pitch: 0.24 },
  clock: { dt: 0.02, rate: 1, unit: 's' },
  scaleNote: '1 m = 20 scene units; solenoid length fixed at 0.40 m. Field lines are traced with the Biot–Savart law through 16 representative loops.',
  init: () => ({ t: 0 }), step: () => {},
  measure: (_s, p) => { const B = solenoidAxis(p.N, p.I, L, p.R, p.z), B0 = solenoidAxis(p.N, p.I, L, p.R, 0); return [{ label: 'Field at sensor', value: q(B * 1000, 'mT', 4), raw: B, tone: 'good' }, { label: 'Field at centre', value: q(B0 * 1000, 'mT', 4), raw: B0 }, { label: 'Long-solenoid estimate μ₀nI', value: q(((MU0 * p.N * p.I) / L) * 1000, 'mT', 4) }, { label: 'Turns per metre', value: q(p.N / L, '1/m') }, { label: 'Ampere-turns', value: q(p.N * p.I, 'A') }, { label: 'Compared with Earth’s field (~50 µT)', value: q(Math.abs(B) / 50e-6, '×') }]; },
  draw: (_s, p, g, c) => {
    lab(g);
    const R = p.R * U, len = L * U, turns = 26;
    g.cylinder([-len / 2, 0, 0], [len / 2, 0, 0], R * 0.18, { color: [0.35, 0.38, 0.45], metal: 0.9, rough: 0.4, opacity: 0.35, surface: 9 });
    for (let i = 0; i < turns; i++) g.torus([-len / 2 + (len * (i + 0.5)) / turns, 0, 0], R, copper, [0, 0, Math.PI / 2]);
    g.pick('coil', [-len / 2, R, 0], 0.8);
    if (p.I !== 0) for (const line of solenoidLines(p.R, Math.sign(p.I))) { const a = clamp(0.2 + Math.abs(p.I * p.N) / 9000, 0.2, 0.75); g.polyline(line, [0.35, 0.65, 1], 1.4, a, true); for (let i = Math.floor(c.time * (4 + Math.abs(p.I))) % 28; i < line.length - 1; i += 28) g.line(line[i], line[i + 1], [0.8, 0.95, 1], 3.5, 0.9, true); }
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2 + c.time * p.I * 0.25; if (p.I !== 0) g.sprite([len / 2, R * Math.cos(a), R * Math.sin(a)], [1, 0.75, 0.3], 0.2, 0.9); }
    const sx = p.z * U, B = solenoidAxis(p.N, p.I, L, p.R, p.z);
    g.sphere([sx, 0, 0], 0.24, { color: [1, 0.95, 0.7], emissive: 0.8 }, { id: 'sensor', drag: true, pick: 0.8 });
    if (Math.abs(B) > 1e-7) g.arrow([sx, 0, 0], [sx + Math.sign(B) * clamp(1 + Math.log10(Math.abs(B) * 1000), 0.3, 3.5), 0, 0], [1, 0.9, 0.45], 0.06, 'B');
    g.label([sx, -R - 0.8, 0], `${fmt(B * 1000)} mT`, 'measure'); g.measureLine([-len / 2, -R - 1.8, 0], [len / 2, -R - 1.8, 0], 'length 0.40 m');
    if (p.I) { g.label([len / 2 + 1, R + 0.4, 0], p.I > 0 ? 'N' : 'S', 'name'); g.label([-len / 2 - 1, R + 0.4, 0], p.I > 0 ? 'S' : 'N', 'name'); }
  },
  drag: { plane: 'xy', move: (_id, pt, _s, _p, set) => set({ z: Math.round(clamp(pt[0] / U, -0.5, 0.5) * 200) / 200 }) },
  inspect: (id, _s, p) => ({ title: id === 'sensor' ? 'Hall sensor' : 'Solenoid', rows: [{ label: 'Field at sensor', value: q(solenoidAxis(p.N, p.I, L, p.R, p.z) * 1000, 'mT') }, { label: 'Radius', value: q(p.R, 'm') }, { label: 'Turns', value: String(p.N) }] }),
  chart: (_s, p: Params) => { const pts: [number, number][] = []; for (let z = -0.5; z <= 0.501; z += 0.01) pts.push([z, solenoidAxis(p.N, p.I, L, p.R, z) * 1000]); return { title: 'Field along the axis', x: 'z (m)', y: 'B (mT)', series: [{ name: 'B(z)', pts }], marker: [p.z, solenoidAxis(p.N, p.I, L, p.R, p.z) * 1000] }; },
  equations: [{ title: 'Finite solenoid, on the axis', tex: 'B(z)=\\dfrac{\\mu_0 NI}{2L}\\left[\\dfrac{z+L/2}{\\sqrt{R^2+(z+L/2)^2}}-\\dfrac{z-L/2}{\\sqrt{R^2+(z-L/2)^2}}\\right]', vars: [['B', 'magnetic flux density', 'T'], ['N', 'turns', '—'], ['I', 'current', 'A'], ['L, R', 'length and radius', 'm']] }],
  assumptions: ['Air core, thin tightly wound coil, steady current.', 'Readouts use the analytic on-axis formula; field-line shapes use a discretised Biot–Savart sum.', 'Line brightness, not line count, changes with strength.'],
  learn: { observe: 'A nearly uniform field inside the coil that spreads and loops back outside.', law: 'The Biot–Savart law (equivalently Ampère’s law).', variables: 'Field grows with current and turns. A wider coil weakens the field and softens the ends.', why: 'Contributions from neighbouring turns add inside and largely cancel outside.', world: 'MRI scanners, relays, door locks and scrapyard cranes are electromagnets.' },
  whatIfs: [{ label: 'What if the current reversed?', note: 'The poles swap.', apply: (p) => ({ I: -p.I }) }, { label: 'What if there were twice the turns?', note: 'Twice the field.', apply: (p) => ({ N: Math.min(2000, p.N * 2) }) }, { label: 'What if the coil were wider?', note: 'Weaker central field.', apply: () => ({ R: 0.12 }) }],
  challenge: { title: 'Ten millitesla', prompt: 'Produce 10.0 mT (±0.1 mT) at the centre of the coil, with the sensor there.', check: (_s, p) => { const B = solenoidAxis(p.N, p.I, L, p.R, p.z) * 1000; return { pass: Math.abs(p.z) < 0.006 && Math.abs(Math.abs(B) - 10) <= 0.1, status: Math.abs(p.z) >= 0.006 ? 'Move the sensor to z = 0.' : `B = ${B.toFixed(3)} mT` }; } },
});
