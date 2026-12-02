import { defineExperiment, Params } from '../../../engine/simulation/types';
import { V2, unit, trace, Surface, snell, criticalAngle, fresnel, refractiveIndex, wavelengthColor, prismDeviation, minDeviationIncidence, guideReflections, thinLens, blurDiameter, Glass } from '../physics/rays';
import { Scene, SURF } from '../../../engine/renderer/scene';
import { V3, DEG, clamp } from '../../../engine/math/vec';
import { C } from '../../../data/constants';
import { fmt, q } from '../../../utils/format';

const H = 0.6; // beam height above the bench
const W = (p: V2, h = H): V3 => [p[0], h, -p[1]];
const idle = { init: () => ({}) };
const bench = (g: Scene) => {
  g.studio(); g.tint = [0.75, 0.4, 1]; g.bloom = 0.95; g.floor(-1.2, 28, [0.012, 0.012, 0.028], [0.26, 0.16, 0.52]);
  g.box([0, -0.35, 0], [21, 0.5, 13], { color: [0.018, 0.02, 0.032], metal: 0.65, rough: 0.55 });
  for (let x = -10; x <= 10; x++) for (let z = -6; z <= 6; z++) g.sprite([x, -0.06, z], [0.25, 0.3, 0.55], 0.035, 0.7);
};
function beam(g: Scene, pts: V3[], color: V3, strength = 1, width = 2.6) { g.polyline(pts, color, width * 3.2, 0.12 * strength, true); g.polyline(pts, color, width, 0.95 * strength, true); }
function laser(g: Scene, tip: V2, dir: V2, id = 'laser', color: V3 = [1, 0.2, 0.2], drag = false) {
  const d = unit(dir), back: V2 = [tip[0] - d[0] * 1.4, tip[1] - d[1] * 1.4];
  g.cylinder(W(back), W(tip), 0.27, { color: [0.08, 0.09, 0.13], metal: 0.85, rough: 0.3 }, { id, pick: 0.8, drag });
  g.cylinder(W([tip[0] - d[0] * 0.12, tip[1] - d[1] * 0.12]), W(tip), 0.29, { color: [0.7, 0.72, 0.8], metal: 0.9, rough: 0.2 });
  g.cylinder(W([(back[0] + tip[0]) / 2, (back[1] + tip[1]) / 2], -0.1), W([(back[0] + tip[0]) / 2, (back[1] + tip[1]) / 2], H - 0.2), 0.08, { color: [0.4, 0.43, 0.5], metal: 0.9, rough: 0.35 });
  g.sprite(W(tip), color, 0.4, 0.8);
}
/** Protractor arc between two directions measured from the surface normal. */
function arc(g: Scene, c: V2, from: number, to: number, r: number, color: V3, text: string) {
  g.circle(W(c), r, color, 1.6, 0.9, 'xz', 32, -from, -to);
  const m = (from + to) / 2; g.label(W([c[0] + Math.cos(m) * (r + 0.55), c[1] + Math.sin(m) * (r + 0.55)]), text, 'measure');
}
function prismMesh(g: Scene, key: string, poly: V2[], h0: number, h1: number, color: V3) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const quad = (a: V3, b: V3, c: V3, d: V3, n: V3) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) nor.push(...n); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], n = unit([b[1] - a[1], -(b[0] - a[0])]); quad(W(a, h0), W(b, h0), W(b, h1), W(a, h1), [n[0], 0, -n[1]]); g.line(W(a, h1), W(b, h1), [0.75, 0.82, 1], 1.4, 0.8); g.line(W(a, h0), W(b, h0), [0.5, 0.55, 0.9], 1, 0.4); g.line(W(a, h0), W(a, h1), [0.5, 0.55, 0.9], 1, 0.5); });
  const o = pos.length / 3; for (const p of poly) { pos.push(...W(p, h1)); nor.push(0, 1, 0); } for (let i = 1; i < poly.length - 1; i++) idx.push(o, o + i, o + i + 1);
  g.custom(key, { positions: new Float32Array(pos), normals: new Float32Array(nor), indices: new Uint32Array(idx) }, { color, surface: SURF.glass, opacity: 0.12, emissive: 0.01 });
}

// ───────────────────────── 1. Reflection
const SRC: V2 = [-7, 3.5];
function mirrorSetup(p: Params) {
  const c: V2 = [p.mx, p.my], t = p.tilt * DEG, u: V2 = [Math.cos(t), Math.sin(t)];
  const a: V2 = [c[0] - u[0] * 2.2, c[1] - u[1] * 2.2], b: V2 = [c[0] + u[0] * 2.2, c[1] + u[1] * 2.2];
  const dir: V2 = [Math.cos(p.beam * DEG), Math.sin(p.beam * DEG)];
  const target: V2 = [6.5, p.ty];
  const surfaces: Surface[] = [{ a, b, kind: 'mirror', id: 'mirror' }, { a: [target[0], target[1] - 0.35], b: [target[0], target[1] + 0.35], kind: 'stop', id: 'target' }];
  if (p.second) surfaces.push({ a: [-3, 5], b: [3, 5], kind: 'mirror', id: 'mirror2' });
  const r = trace(SRC, dir, surfaces);
  // Angle of incidence at the movable mirror (if the beam reaches it).
  const i = r.hits.findIndex((h) => h.id === 'mirror');
  let incidence: number | null = null, point: V2 | null = null, normal: V2 | null = null;
  if (i >= 0) { const from = r.points[i], at = r.points[i + 1], d = unit([at[0] - from[0], at[1] - from[1]]); normal = [-u[1], u[0]]; if (d[0] * normal[0] + d[1] * normal[1] > 0) normal = [-normal[0], -normal[1]]; incidence = Math.acos(clamp(-(d[0] * normal[0] + d[1] * normal[1]), -1, 1)) / DEG; point = at; }
  return { c, a, b, dir, target, r, incidence, point, normal, onTarget: r.hits.some((h) => h.id === 'target') };
}
export const reflectionExp = defineExperiment<object>({
  id: 'reflection', lab: 'optics', name: 'Reflection', blurb: 'Steer a laser with mirrors and hit the detector.', ...idle,
  params: [
    { key: 'beam', label: 'Laser direction', type: 'range', unit: '°', min: -80, max: 40, step: 0.5 }, { key: 'tilt', label: 'Mirror rotation', type: 'range', unit: '°', min: -90, max: 90, step: 0.5 },
    { key: 'mx', label: 'Mirror x', type: 'range', unit: 'units', min: -5, max: 5, step: 0.1, hint: 'Drag the mirror to move it.' }, { key: 'my', label: 'Mirror y', type: 'range', unit: 'units', min: -5, max: 3, step: 0.1 },
    { key: 'ty', label: 'Detector position', type: 'range', unit: 'units', min: -5, max: 5, step: 0.1 }, { key: 'second', label: 'Add a second mirror', type: 'toggle' },
  ],
  defaults: { beam: -35, tilt: 8, mx: 0, my: -2, ty: -1.5, second: false },
  view: { target: [0, 0, 0], distance: 18, yaw: 0, pitch: 1.02 },
  measure: (_s, p) => { const k = mirrorSetup(p); return [{ label: 'Angle of incidence', value: k.incidence === null ? 'Beam misses the mirror' : q(k.incidence, '°', 4), raw: k.incidence ?? NaN, tone: k.incidence === null ? 'warn' : 'good' }, { label: 'Angle of reflection', value: k.incidence === null ? '—' : q(k.incidence, '°', 4), raw: k.incidence ?? NaN }, { label: 'Total turn of the beam', value: k.incidence === null ? '—' : q(180 - 2 * k.incidence, '°', 4) }, { label: 'Mirror reflections', value: String(k.r.hits.filter((h) => h.id !== 'target').length), raw: k.r.hits.filter((h) => h.id !== 'target').length }, { label: 'Detector', value: k.onTarget ? 'Illuminated' : 'Dark', tone: k.onTarget ? 'good' : undefined }]; },
  draw: (_s, p, g) => {
    bench(g); const k = mirrorSetup(p);
    laser(g, SRC, k.dir);
    const mirrorBar = (a: V2, b: V2, id: string, drag: boolean) => { const mid: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = Math.hypot(b[0] - a[0], b[1] - a[1]); g.box(W(mid, 0.55), [L, 1.2, 0.12], { color: [0.82, 0.86, 0.92], metal: 1, rough: 0.08 }, { rot: [0, Math.atan2(b[1] - a[1], b[0] - a[0]), 0] }); g.pick(id, W(mid), 1.1, drag); g.line(W(a, 1.18), W(b, 1.18), [0.8, 0.9, 1], 1.5, 0.9); };
    mirrorBar(k.a, k.b, 'mirror', true); if (p.second) mirrorBar([-3, 5], [3, 5], 'mirror2', false);
    g.box(W(k.target, 0.5), [0.35, 1.1, 0.75], { color: k.onTarget ? [0.2, 1, 0.5] : [0.12, 0.15, 0.22], emissive: k.onTarget ? 1.2 : 0, metal: 0.5, rough: 0.35 }, { id: 'target', drag: true }); g.label(W(k.target, 1.6), k.onTarget ? 'detector: hit' : 'detector', 'name');
    beam(g, k.r.points.map((x) => W(x)), [1, 0.16, 0.18]);
    if (k.point && k.normal && k.incidence !== null) {
      const n = k.normal, P = k.point; g.dashed(W(P), W([P[0] + n[0] * 3.2, P[1] + n[1] * 3.2]), [0.7, 0.8, 1], 0.18, 1.3, 0.8); g.label(W([P[0] + n[0] * 3.6, P[1] + n[1] * 3.6]), 'normal', 'dim');
      const na = Math.atan2(n[1], n[0]);
      const i = k.r.hits.findIndex((h) => h.id === 'mirror'), from = k.r.points[i], next = k.r.points[i + 2];
      const wrap = (a: number) => na + Math.atan2(Math.sin(a - na), Math.cos(a - na));
      arc(g, P, na, wrap(Math.atan2(from[1] - P[1], from[0] - P[0])), 1.2, [1, 0.75, 0.35], `i ${k.incidence.toFixed(1)}°`);
      arc(g, P, na, wrap(Math.atan2(next[1] - P[1], next[0] - P[0])), 1.65, [0.45, 0.9, 1], `r ${k.incidence.toFixed(1)}°`);
    }
  },
  drag: { plane: 'xz', move: (id, pt, _s, _p, set) => { if (id === 'mirror') set({ mx: +clamp(pt[0], -5, 5).toFixed(1), my: +clamp(-pt[2], -5, 3).toFixed(1) }); else if (id === 'target') set({ ty: +clamp(-pt[2], -5, 5).toFixed(1) }); } },
  inspect: (id, _s, p) => ({ title: id === 'target' ? 'Detector' : id === 'laser' ? 'Laser' : 'Plane mirror', rows: id === 'mirror' ? [{ label: 'Rotation', value: q(p.tilt, '°') }, { label: 'Centre', value: `${fmt(p.mx)}, ${fmt(p.my)}` }, { label: 'Reflectivity', value: 'Ideal, 100 %' }] : id === 'target' ? [{ label: 'Height', value: fmt(p.ty) }, { label: 'State', value: mirrorSetup(p).onTarget ? 'Hit' : 'Not hit' }] : [{ label: 'Direction', value: q(p.beam, '°') }] }),
  equations: [{ title: 'Law of reflection', tex: '\\theta_r=\\theta_i', vars: [['\\theta_i', 'incidence angle from the normal', '°'], ['\\theta_r', 'reflection angle from the normal', '°']] }, { title: 'Vector form used by the tracer', tex: '\\mathbf d\'=\\mathbf d-2(\\mathbf d\\cdot\\hat{\\mathbf n})\\hat{\\mathbf n}', vars: [['\\mathbf d', 'ray direction', '—'], ['\\hat{\\mathbf n}', 'unit normal', '—']] }],
  assumptions: ['Perfect plane mirrors and an infinitely thin beam.', 'Rays are confined to the bench plane.'],
  learn: { observe: 'The beam leaves the mirror at the same angle to the normal as it arrived.', law: 'The law of reflection.', variables: 'Mirror angle and position, and laser direction. Rotating a mirror by x turns the reflected beam by 2x.', why: 'Reflection reverses the velocity component along the normal and keeps the parallel one.', world: 'Periscopes, telescope mirrors and laser scanners.' },
  whatIfs: [{ label: 'What if the mirror rotated 5° more?', note: 'The beam swings by 10°.', apply: (p) => ({ tilt: clamp(p.tilt + 5, -90, 90) }) }, { label: 'What if a second mirror were added?', note: 'Multiple reflections.', apply: () => ({ second: true }) }, { label: 'What if the laser aimed 10° lower?', note: 'The angle of incidence changes with it.', apply: (p) => ({ beam: clamp(p.beam - 10, -80, 40) }) }],
  challenge: { title: 'Light the detector', prompt: 'Place the detector at y = 2.0 or higher, then use the mirror to send the beam onto it.', check: (_s, p) => { const k = mirrorSetup(p); return { pass: p.ty >= 2 && k.onTarget && k.r.hits.some((h) => h.id === 'mirror'), status: p.ty < 2 ? 'Move the detector to 2.0 or higher.' : k.onTarget ? 'Detector lit' : 'Not yet' }; } },
});

// ───────────────────────── 2. Refraction
const MEDIA = [{ value: '1.000293', label: 'Air' }, { value: '1.333', label: 'Water' }, { value: '1.46', label: 'Fused silica' }, { value: '1.52', label: 'Crown glass' }, { value: '2.417', label: 'Diamond' }];
const mediumSelect = (key: string, label: string) => ({ key: key + 'Pick', label, type: 'select' as const, options: [...MEDIA, { value: 'custom', label: 'Custom' }], expand: (v: string) => (v === 'custom' ? {} : { [key]: +v }) });
export const refractionExp = defineExperiment<object>({
  id: 'refraction', lab: 'optics', name: 'Refraction', blurb: 'Cross a boundary between two media and test Snell’s law.', ...idle,
  params: [mediumSelect('n1', 'Upper medium'), { key: 'n1', label: 'n₁', type: 'range', unit: '', min: 1, max: 2.5, step: 0.001 }, mediumSelect('n2', 'Lower medium'), { key: 'n2', label: 'n₂', type: 'range', unit: '', min: 1, max: 2.5, step: 0.001 }, { key: 'angle', label: 'Angle of incidence', type: 'range', unit: '°', min: 0, max: 89, step: 0.1, hint: 'Drag the laser.' }],
  defaults: { n1Pick: 'custom', n1: 1, n2Pick: '1.52', n2: 1.5, angle: 50 },
  view: { target: [0, 0, 0], distance: 16.5, yaw: 0, pitch: 1.0 },
  measure: (_s, p) => { const t = snell(p.n1, p.n2, p.angle * DEG), R = fresnel(p.n1, p.n2, p.angle * DEG), c = criticalAngle(p.n1, p.n2); return [{ label: 'Refraction angle θ₂', value: t === null ? 'None: total internal reflection' : q(t / DEG, '°', 4), raw: t === null ? NaN : t / DEG, tone: t === null ? 'warn' : 'good' }, { label: 'Incidence angle θ₁', value: q(p.angle, '°', 4), raw: p.angle }, { label: 'n₁ sin θ₁', value: fmt(p.n1 * Math.sin(p.angle * DEG), 4) }, { label: 'n₂ sin θ₂', value: t === null ? '—' : fmt(p.n2 * Math.sin(t), 4) }, { label: 'Reflected fraction', value: q(R * 100, '%'), raw: R }, { label: 'Transmitted fraction', value: q((1 - R) * 100, '%') }, { label: 'Speed above / below', value: `${fmt(C / p.n1 / 1e8)} / ${fmt(C / p.n2 / 1e8)} × 10⁸ m/s` }, { label: 'Critical angle', value: c === null ? 'None (light slows or keeps speed)' : q(c / DEG, '°', 4) }]; },
  draw: (_s, p, g) => {
    bench(g);
    for (const [n, y0, y1, key] of [[p.n1, 0, 5.2, 'top'], [p.n2, -5.2, 0, 'bottom']] as [number, number, number, string][]) if (n > 1.01) prismMesh(g, key, [[-8, y0], [8, y0], [8, y1], [-8, y1]], 0.05, 0.4, [0.2 + (n - 1) * 0.2, 0.45, 0.9]);
    g.line(W([-8.5, 0]), W([8.5, 0]), [0.7, 0.8, 1], 2, 0.9); g.dashed(W([0, -4.5]), W([0, 4.5]), [0.7, 0.8, 1], 0.2, 1.2, 0.75);
    g.label(W([-6, 3.6]), `n₁ = ${p.n1.toFixed(3)}`, 'name'); g.label(W([-6, -3.6]), `n₂ = ${p.n2.toFixed(3)}`, 'name'); g.label(W([0, 4.9]), 'normal', 'dim');
    const a = p.angle * DEG, src: V2 = [-5.5 * Math.sin(a), 5.5 * Math.cos(a)];
    laser(g, src, [Math.sin(a), -Math.cos(a)], 'laser', [1, 0.2, 0.2], true); g.pick('laser', W(src), 1, true);
    const R = fresnel(p.n1, p.n2, a), t = snell(p.n1, p.n2, a);
    beam(g, [W(src), W([0, 0])], [1, 0.16, 0.18]);
    beam(g, [W([0, 0]), W([5.5 * Math.sin(a), 5.5 * Math.cos(a)])], [1, 0.16, 0.18], clamp(0.12 + R, 0, 1));
    if (t !== null) beam(g, [W([0, 0]), W([6 * Math.sin(t), -6 * Math.cos(t)])], [1, 0.16, 0.18], clamp(0.12 + (1 - R), 0, 1));
    else g.label(W([2.5, -1]), 'total internal reflection', 'measure');
    if (p.angle > 1) { arc(g, [0, 0], Math.PI / 2, Math.PI / 2 + a, 1.5, [1, 0.75, 0.35], `θ₁ ${p.angle.toFixed(1)}°`); if (t !== null) arc(g, [0, 0], -Math.PI / 2, -Math.PI / 2 + t, 1.9, [0.45, 0.9, 1], `θ₂ ${(t / DEG).toFixed(1)}°`); }
  },
  drag: { plane: 'xz', move: (_id, pt, _s, _p, set) => set({ angle: +clamp(Math.atan2(Math.abs(pt[0]), Math.max(0.01, -pt[2])) / DEG, 0, 89).toFixed(1) }) },
  inspect: (_id, _s, p) => ({ title: 'Laser', rows: [{ label: 'Incidence', value: q(p.angle, '°') }], note: 'Drag it around the arc to change the angle.' }),
  chart: (_s, p) => { const pts: [number, number][] = []; for (let a = 0; a <= 89; a += 1) { const t = snell(p.n1, p.n2, a * DEG); if (t !== null) pts.push([a, t / DEG]); } const t = snell(p.n1, p.n2, p.angle * DEG); return { title: 'Refraction against incidence', x: 'θ₁ (°)', y: 'θ₂ (°)', series: [{ name: 'θ₂', pts }], marker: t === null ? undefined : [p.angle, t / DEG] }; },
  equations: [{ title: 'Snell’s law', tex: 'n_1\\sin\\theta_1=n_2\\sin\\theta_2', vars: [['n', 'refractive index, c/v', '—'], ['\\theta', 'angle from the normal', '°']] }, { title: 'Fresnel reflectance (unpolarised)', tex: 'R=\\tfrac12\\left[\\left(\\tfrac{n_1\\cos\\theta_1-n_2\\cos\\theta_2}{n_1\\cos\\theta_1+n_2\\cos\\theta_2}\\right)^{2}+\\left(\\tfrac{n_1\\cos\\theta_2-n_2\\cos\\theta_1}{n_1\\cos\\theta_2+n_2\\cos\\theta_1}\\right)^{2}\\right]', vars: [['R', 'fraction of power reflected', '—']] }],
  assumptions: ['Flat boundary between uniform, non-absorbing media.', 'One wavelength; beam brightness indicates reflected and transmitted power approximately.'],
  learn: { observe: 'The ray bends at the boundary and some light reflects.', law: 'Snell’s law and the Fresnel equations.', variables: 'The index ratio sets the bend. Larger angles reflect more.', why: 'Light changes speed in the new medium, and matching wavefronts along the boundary forces a change of direction.', world: 'A straw looks bent in water, and lenses work entirely through refraction.' },
  whatIfs: [{ label: 'What if the lower medium were diamond?', note: 'Much stronger bending.', apply: () => ({ n2: 2.417, n2Pick: '2.417' }) }, { label: 'What if the two media matched?', note: 'No bend at all.', apply: (p) => ({ n2: p.n1, n2Pick: 'custom' }) }, { label: 'What if light came from the denser side?', note: 'Below the critical angle it bends away from the normal.', apply: (p) => ({ n1: p.n2, n2: p.n1, n1Pick: 'custom', n2Pick: 'custom', angle: Math.min(p.angle, 30) }) }],
  challenge: { title: 'Bend to 25°', prompt: 'From air (n₁ = 1.000) into glass of n₂ = 1.500, set the incidence so the refracted ray is at 25.0° (±0.15°).', check: (_s, p) => { const t = snell(p.n1, p.n2, p.angle * DEG), ok = Math.abs(p.n1 - 1) < 0.0005 && Math.abs(p.n2 - 1.5) < 0.0005; return { pass: ok && t !== null && Math.abs(t / DEG - 25) <= 0.15, status: !ok ? 'Set n₁ = 1.000 and n₂ = 1.500.' : `θ₂ = ${t === null ? '—' : (t / DEG).toFixed(2)}°` }; } },
});

// ───────────────────────── 3. Prism
const SIDE = 5;
export function prismSetup(p: Params, nm: number) {
  const A = p.apex * DEG, hw = SIDE * Math.sin(A / 2), hh = SIDE * Math.cos(A / 2);
  const apex: V2 = [0, hh * 0.55], left: V2 = [-hw, -hh * 0.45], right: V2 = [hw, -hh * 0.45];
  // Entry point halfway up the left face; incoming direction set by the incidence angle from the inward normal.
  const entry: V2 = [(apex[0] + left[0]) / 2, (apex[1] + left[1]) / 2];
  const inward = Math.atan2(-Math.sin(A / 2), Math.cos(A / 2)), a = inward + p.incidence * DEG;
  const dir: V2 = [Math.cos(a), Math.sin(a)], start: V2 = [entry[0] - dir[0] * 5.5, entry[1] - dir[1] * 5.5];
  const poly = [left, right, apex], surfaces: Surface[] = poly.map((v, i) => ({ a: v, b: poly[(i + 1) % 3], kind: 'glass' as const, id: ['base', 'exit', 'entry'][i] }));
  surfaces.push({ a: [8.5, -7], b: [8.5, 5], kind: 'stop', id: 'screen' });
  const n = refractiveIndex(p.glass as Glass, nm), r = trace(start, dir, surfaces, n, 1, 6, 8);
  return { poly, start, dir, n, r, dev: prismDeviation(n, A, p.incidence * DEG) };
}
const SPECTRUM = [405, 435, 465, 495, 525, 555, 580, 605, 630, 660, 700];
export const prismExp = defineExperiment<object>({
  id: 'prism', lab: 'optics', name: 'Prism Dispersion', blurb: 'Split white light using real glass dispersion data.', ...idle,
  params: [
    { key: 'source', label: 'Light source', type: 'select', options: [{ value: 'white', label: 'White light' }, { value: 'mono', label: 'Single wavelength' }] },
    { key: 'nm', label: 'Wavelength', type: 'range', unit: 'nm', min: 380, max: 750, step: 1 },
    { key: 'glass', label: 'Material', type: 'select', options: [{ value: 'bk7', label: 'BK7 crown glass' }, { value: 'sf11', label: 'SF11 dense flint' }, { value: 'silica', label: 'Fused silica' }, { value: 'water', label: 'Water' }] },
    { key: 'apex', label: 'Apex angle', type: 'range', unit: '°', min: 20, max: 75, step: 0.5 }, { key: 'incidence', label: 'Angle of incidence', type: 'range', unit: '°', min: 0, max: 85, step: 0.1 },
  ],
  defaults: { source: 'white', nm: 550, glass: 'sf11', apex: 50, incidence: 55 },
  view: { target: [1.2, 0, 0.6], distance: 18.5, yaw: 0, pitch: 1.02 },
  measure: (_s, p) => {
    const k = prismSetup(p, p.nm), red = prismSetup(p, 700).dev, blue = prismSetup(p, 405).dev;
    return [
      { label: `Refractive index at ${p.nm} nm`, value: fmt(k.n, 5), raw: k.n, tone: 'good' },
      { label: `Deviation at ${p.nm} nm`, value: k.dev === null ? 'Trapped: total internal reflection' : q(k.dev / DEG, '°', 4), raw: k.dev === null ? NaN : k.dev / DEG, tone: k.dev === null ? 'warn' : undefined },
      { label: 'Deviation at 700 nm (red)', value: red === null ? '—' : q(red / DEG, '°', 4) }, { label: 'Deviation at 405 nm (violet)', value: blue === null ? '—' : q(blue / DEG, '°', 4) },
      { label: 'Angular spread (violet − red)', value: red === null || blue === null ? '—' : q((blue - red) / DEG, '°', 4), raw: red === null || blue === null ? NaN : (blue - red) / DEG },
      { label: 'Minimum-deviation incidence', value: (() => { const i = minDeviationIncidence(k.n, p.apex * DEG); return i === null ? 'Not possible' : q(i / DEG, '°', 4); })() },
    ];
  },
  draw: (_s, p, g) => {
    bench(g); const white = p.source === 'white', first = prismSetup(p, white ? 555 : p.nm);
    prismMesh(g, 'prism', first.poly, 0.0, 1.25, [0.6, 0.75, 1]); g.pick('prism', W([0, 0], 1), 1.6);
    laser(g, first.start, first.dir, 'laser', white ? [1, 1, 1] : wavelengthColor(p.nm));
    g.box(W([8.65, -1], 0.7), [0.2, 1.6, 12], { color: [0.12, 0.13, 0.16], rough: 0.9 }); g.pick('screen', W([8.6, -1]), 0.8); g.label(W([8.6, 5.4], 1.6), 'screen', 'name');
    const list = white ? SPECTRUM : [p.nm];
    if (white) beam(g, [W(first.start), W(first.r.points[1])], [1, 0.97, 0.94], 1, 3.4);
    for (const nm of list) {
      const k = white ? prismSetup(p, nm) : first, col = wavelengthColor(nm), pts = k.r.points.map((x) => W(x));
      beam(g, white ? pts.slice(1) : pts, col, white ? 0.75 : 1, white ? 1.8 : 3);
      if (k.r.hits[k.r.hits.length - 1]?.id === 'screen') { const e = k.r.points[k.r.points.length - 1]; g.sprite(W([e[0] - 0.05, e[1]], H), col, 0.45, 0.9); }
    }
    const exit = first.r.points.length > 2 ? first.r.points[2] : null;
    if (exit) { const d0 = first.dir; g.dashed(W(first.r.points[1]), W([first.r.points[1][0] + d0[0] * 7, first.r.points[1][1] + d0[1] * 7]), [0.6, 0.65, 0.8], 0.2, 1, 0.45); if (first.dev !== null) g.label(W([exit[0] + 1.8, exit[1] + 0.9]), `δ ${(first.dev / DEG).toFixed(2)}°`, 'measure'); }
    g.label(W([0, -3.4]), `apex ${p.apex}° · incidence ${p.incidence.toFixed(1)}°`, 'dim');
  },
  inspect: (id, _s, p) => id === 'prism' ? { title: 'Prism', subtitle: String(p.glass).toUpperCase(), rows: [405, 486, 589, 656, 700].map((nm) => ({ label: `n at ${nm} nm`, value: fmt(refractiveIndex(p.glass, nm), 5) })) } : { title: id === 'screen' ? 'Screen' : 'Light source', rows: [{ label: 'Mode', value: p.source === 'white' ? '11 sampled wavelengths' : `${p.nm} nm` }] },
  chart: (_s, p) => { const pts: [number, number][] = []; for (let nm = 380; nm <= 750; nm += 5) pts.push([nm, refractiveIndex(p.glass, nm)]); return { title: 'Dispersion curve', x: 'λ (nm)', y: 'n', series: [{ name: 'n(λ)', pts }], marker: [p.nm, refractiveIndex(p.glass, p.nm)] }; },
  equations: [{ title: 'Prism deviation', tex: '\\delta=\\theta_1+\\theta_2-A,\\quad \\sin\\theta_2=n\\sin\\!\\big(A-\\arcsin\\tfrac{\\sin\\theta_1}{n}\\big)', vars: [['\\delta', 'total deviation', '°'], ['A', 'apex angle', '°'], ['\\theta_1', 'incidence angle', '°'], ['\\theta_2', 'exit angle', '°']] }, { title: 'Sellmeier dispersion', tex: 'n^2(\\lambda)=1+\\sum_{i=1}^{3}\\dfrac{B_i\\lambda^2}{\\lambda^2-C_i}', vars: [['\\lambda', 'wavelength', 'µm'], ['B_i,C_i', 'measured glass constants', '—, µm²']] }],
  assumptions: ['Sellmeier coefficients for BK7, SF11 and fused silica; a two-term Cauchy fit for water.', 'Surrounding index 1.000. Partial reflections are not drawn.', 'White light is represented by 11 wavelengths; on-screen colours are approximations.'],
  learn: { observe: 'White light fans into colours, violet bent most.', law: 'Snell’s law with a wavelength-dependent refractive index.', variables: 'Glass type sets the spread; apex angle and incidence set the deviation.', why: 'Shorter wavelengths travel more slowly in glass, so they refract more at both faces.', world: 'Spectrometers identify elements this way, and the same effect inside droplets makes rainbows.' },
  whatIfs: [{ label: 'What if it were crown glass?', note: 'Less dispersion than flint.', apply: () => ({ glass: 'bk7' }) }, { label: 'What if it were made of water?', note: 'Small deviation, small spread.', apply: () => ({ glass: 'water' }) }, { label: 'What if the apex angle were 65°?', note: 'Stronger bending; some light may be trapped.', apply: () => ({ apex: 65 }) }],
  challenge: { title: 'Minimum deviation', prompt: 'Switch to a single wavelength and find the incidence angle that gives minimum deviation (within 0.5°).', check: (_s, p) => { const i = minDeviationIncidence(refractiveIndex(p.glass, p.nm), p.apex * DEG), d = i === null ? Infinity : Math.abs(p.incidence - i / DEG); return { pass: p.source === 'mono' && d <= 0.5, status: p.source !== 'mono' ? 'Choose “Single wavelength”.' : `Deviation now ${(() => { const x = prismSetup(p, p.nm).dev; return x === null ? '—' : (x / DEG).toFixed(3) + '°'; })()}. Look for the smallest value.` }; } },
});

// ───────────────────────── 4. Lenses
const OX = -8, K = 10; // 1 scene unit = 10 cm
const SCREEN = 120, APERTURE = 4;
export function lensSetup(p: Params) {
  const f = p.kind === 'convex' ? p.f : -p.f, u = p.u, t = thinLens(f, u), screenDist = SCREEN - u;
  return { f, u, ...t, screenDist, blur: blurDiameter(APERTURE, t.v, screenDist), image: t.m * p.h };
}
export const lensExp = defineExperiment<object>({
  id: 'lenses', lab: 'optics', name: 'Convex & Concave Lenses', blurb: 'Form images with a thin lens and bring a screen into focus.', ...idle,
  params: [{ key: 'kind', label: 'Lens', type: 'select', options: [{ value: 'convex', label: 'Convex (converging)' }, { value: 'concave', label: 'Concave (diverging)' }] }, { key: 'f', label: 'Focal length magnitude', type: 'range', unit: 'cm', min: 8, max: 60, step: 0.5 }, { key: 'u', label: 'Object-to-lens distance', type: 'range', unit: 'cm', min: 5, max: 115, step: 0.1, hint: 'Drag the lens along the bench.' }, { key: 'h', label: 'Object height', type: 'range', unit: 'cm', min: 2, max: 18, step: 0.5 }, { key: 'rays', label: 'Principal rays', type: 'toggle' }],
  defaults: { kind: 'convex', f: 25, u: 55, h: 10, rays: true },
  view: { target: [-2, 0.6, 0], distance: 17.5, yaw: 0, pitch: 0.34 },
  scaleNote: '1 scene unit = 10 cm. The screen sits 120 cm from the object.',
  measure: (_s, p) => { const k = lensSetup(p); return [{ label: 'Image distance v', value: Number.isFinite(k.v) ? q(k.v, 'cm', 4) : 'At infinity', raw: k.v, tone: 'good' }, { label: 'Image type', value: !Number.isFinite(k.v) ? 'No image (parallel rays out)' : k.real ? 'Real, inverted' : 'Virtual, upright' }, { label: 'Magnification m = −v/u', value: Number.isFinite(k.m) ? fmt(k.m) : '∞', raw: k.m }, { label: 'Image height', value: Number.isFinite(k.image) ? q(Math.abs(k.image), 'cm') : '∞' }, { label: 'Focal length (signed)', value: q(k.f, 'cm') }, { label: 'Lens power', value: q(100 / k.f, 'dioptres') }, { label: 'Screen distance behind lens', value: q(k.screenDist, 'cm') }, { label: 'Blur spot on screen', value: q(k.blur, 'cm'), raw: k.blur, tone: k.blur < 0.1 ? 'good' : undefined }]; },
  draw: (_s, p, g) => {
    bench(g); const k = lensSetup(p), lx = OX + k.u / K, sx = OX + SCREEN / K, y0 = 0.9, h = p.h / K;
    const P = (x: number, y: number): V3 => [x, y0 + y, 0];
    g.box([-1, 0.05, 0], [19, 0.18, 0.55], { color: [0.35, 0.38, 0.46], metal: 0.85, rough: 0.35, surface: SURF.brushed });
    for (let cm = 0; cm <= 150; cm += 10) { const x = OX + cm / K; if (x > 8.5) break; g.line([x, 0.17, 0.28], [x, 0.17, 0.55], [0.7, 0.75, 1], 1.5, 0.8); if (cm % 20 === 0) g.label([x, 0.1, 1.1], `${cm}`, 'dim'); }
    g.line(P(-9.5, 0), P(9.5, 0), [0.55, 0.6, 0.85], 1, 0.55);
    g.arrow(P(OX, 0), P(OX, h), [1, 0.72, 0.28], 0.07); g.sphere(P(OX, h), 0.1, { color: [1, 0.8, 0.4], emissive: 1 }, { id: 'object', pick: 0.8 }); g.label(P(OX, h + 0.45), 'object', 'name');
    // Lens drawn as a slim ellipsoid (convex) or a frame with flared rims (concave).
    const half = Math.max(APERTURE / K / 2, h + 0.25);
    const glass = { color: [0.6, 0.8, 1] as V3, surface: SURF.glass, opacity: 0.2 };
    if (k.f > 0) g.meshes.push({ mesh: 'sphere', matrix: new Float32Array([0.22, 0, 0, 0, 0, half, 0, 0, 0, 0, half * 0.8, 0, lx, y0, 0, 1]), mat: glass });
    else for (const s of [-1, 1]) g.cylinder(P(lx, 0), P(lx, s * half), 0.07, glass);
    for (const s of [-1, 1]) { const tip = P(lx, s * half), spread = k.f > 0 ? 0.2 : -0.2; g.line(P(lx, 0), tip, [0.75, 0.88, 1], 2, 0.85); g.line(tip, P(lx - 0.2, s * (half - spread)), [0.75, 0.88, 1], 2, 0.85); g.line(tip, P(lx + 0.2, s * (half - spread)), [0.75, 0.88, 1], 2, 0.85); }
    g.pick('lens', P(lx, 0), 1, true); g.label(P(lx, half + 0.45), `${p.kind} lens · f ${fmt(k.f)} cm`, 'name');
    g.cylinder([lx, 0.1, 0], [lx, Math.max(0.15, y0 - half), 0], 0.08, { color: [0.5, 0.55, 0.65], metal: 0.9, rough: 0.3 });
    for (const s of [-1, 1]) { const x = lx + (s * p.f) / K; g.sphere(P(x, 0), 0.09, { color: [0.8, 0.5, 1], emissive: 1 }); g.label(P(x, -0.45), s < 0 ? 'F' : "F′", 'dim'); }
    g.box(P(sx + 0.08, 0), [0.12, 3.6, 2.4], { color: [0.16, 0.17, 0.2], rough: 0.95 }, { id: 'screen' }); g.label(P(sx, 2.2), 'screen', 'name');
    const vx = lx + k.v / K;
    if (p.rays) {
      // Three construction rays through the tip: parallel, through the centre, and via the front focal point.
      const thin = (y: number, slopeOut: number, col: V3) => {
        const end = sx, yEnd = y + slopeOut * (end - lx);
        beam(g, [P(OX, h), P(lx, y), P(end, yEnd)], col, 0.9, 1.9);
        if (!k.real && Number.isFinite(k.v)) g.dashed(P(lx, y), P(Math.max(-10, vx), y + slopeOut * (Math.max(-10, vx) - lx)), col, 0.16, 1.2, 0.65);
      };
      const f = k.f / K, u = k.u / K;
      const out = (y: number, slopeIn: number) => slopeIn - y / f; // thin-lens ray transfer
      thin(h, out(h, 0), [1, 0.35, 0.35]);
      thin(0, out(0, -h / u), [0.35, 1, 0.55]);
      if (Math.abs(u - f) > 0.15) { const y = (h * f) / (f - u); if (Math.abs(y) < 4) thin(y, out(y, (y - h) / u), [0.4, 0.65, 1]); }
    }
    if (Number.isFinite(k.v) && Math.abs(k.image / K) < 4 && vx > -10 && vx < 10) {
      const tip = P(vx, k.image / K);
      if (k.real) g.arrow(P(vx, 0), tip, [0.4, 0.95, 1], 0.055); else g.dashed(P(vx, 0), tip, [0.4, 0.95, 1], 0.12, 3, 0.95);
      g.label(P(vx, k.image / K + (k.image >= 0 ? 0.45 : -0.45)), k.real ? 'real image' : 'virtual image', 'measure');
    }
    // The spot of light from the object tip on the screen, sized by the computed blur.
    const spotY = clamp((-p.h * k.screenDist) / k.u / K, -1.7, 1.7), r = Math.max(0.07, k.blur / K / 2);
    g.sprite(P(sx - 0.05, spotY), [1, 0.8, 0.45], Math.min(2, r * 2.2), clamp(0.25 / r, 0.2, 1));
    g.label(P(sx, -2.2), k.blur < 0.1 ? 'in focus' : `blur ${fmt(k.blur)} cm`, 'measure');
  },
  drag: { plane: 'xy', move: (id, pt, _s, _p, set) => { if (id === 'lens') set({ u: +clamp((pt[0] - OX) * K, 5, 115).toFixed(1) }); } },
  inspect: (id, _s, p) => { const k = lensSetup(p); return { title: id === 'lens' ? 'Thin lens' : id === 'screen' ? 'Screen' : 'Object', rows: id === 'lens' ? [{ label: 'Focal length', value: q(k.f, 'cm') }, { label: 'Aperture used for blur', value: q(APERTURE, 'cm') }] : id === 'screen' ? [{ label: 'Distance from object', value: q(SCREEN, 'cm') }, { label: 'Blur', value: q(k.blur, 'cm') }] : [{ label: 'Height', value: q(p.h, 'cm') }, { label: 'Distance to lens', value: q(p.u, 'cm') }] }; },
  chart: (_s, p) => { const pts: [number, number][] = []; for (let u = 5; u <= 115; u += 0.5) pts.push([u, Math.min(12, lensSetup({ ...p, u }).blur)]); return { title: 'Blur on the screen against lens position', x: 'u (cm)', y: 'blur (cm)', series: [{ name: 'blur', pts }], marker: [p.u, Math.min(12, lensSetup(p).blur)] }; },
  equations: [{ title: 'Thin-lens equation', tex: '\\dfrac1f=\\dfrac1u+\\dfrac1v', vars: [['f', 'focal length (negative if diverging)', 'cm'], ['u', 'object distance', 'cm'], ['v', 'image distance (negative if virtual)', 'cm']] }, { title: 'Magnification and blur', tex: 'm=-\\dfrac vu,\\qquad b=D\\left|1-\\dfrac{s}{v}\\right|', vars: [['m', 'magnification', '—'], ['b', 'blur diameter', 'cm'], ['D', 'aperture, 4', 'cm'], ['s', 'lens-to-screen distance', 'cm']] }],
  assumptions: ['Ideal thin lens with paraxial rays: no aberrations or colour fringing.', 'The lens drawing is enlarged to catch the construction rays.', 'Blur ignores diffraction.'],
  learn: { observe: 'Rays from one point meet again (a real image) or only appear to (a virtual one).', law: 'The thin-lens equation from refraction at two curved surfaces.', variables: 'Object distance and focal length set where the image forms and how large it is.', why: 'A converging lens bends rays more the farther they strike from its centre, so they cross at a common point.', world: 'Cameras, projectors, spectacles and the eye itself.' },
  whatIfs: [{ label: 'What if the lens were concave?', note: 'Always a small virtual image.', apply: () => ({ kind: 'concave' }) }, { label: 'What if the object sat inside the focal length?', note: 'A magnifying glass.', apply: (p) => ({ u: +(p.f * 0.6).toFixed(1), kind: 'convex' }) }, { label: 'What if the lens were stronger?', note: 'Shorter focal length.', apply: (p) => ({ f: Math.max(8, p.f * 0.6) }) }],
  challenge: { title: 'Focus the screen', prompt: 'Move a convex lens until the image is sharp on the screen (blur under 0.10 cm).', check: (_s, p) => { const k = lensSetup(p); return { pass: p.kind === 'convex' && k.blur < 0.1, status: p.kind !== 'convex' ? 'Use a convex lens.' : p.f > 30 ? `Blur ${k.blur.toFixed(2)} cm. Focus needs f ≤ 30 cm here.` : `Blur ${k.blur.toFixed(2)} cm` }; } },
});

// ───────────────────────── 5. Total internal reflection
const FL = 8, FH = 1.1;
export const tirExp = defineExperiment<object>({
  id: 'total-internal-reflection', lab: 'optics', name: 'Total Internal Reflection', blurb: 'Find the critical angle, then trap light inside a fibre.', ...idle,
  params: [{ key: 'view', label: 'Demonstration', type: 'select', options: [{ value: 'block', label: 'Semicircular block' }, { value: 'fiber', label: 'Light guide' }] }, { key: 'n1', label: 'Index inside (n₁)', type: 'range', unit: '', min: 1, max: 2.5, step: 0.001 }, { key: 'n2', label: 'Index outside (n₂)', type: 'range', unit: '', min: 1, max: 2, step: 0.001 }, { key: 'angle', label: 'Angle inside, from the normal', type: 'range', unit: '°', min: 0, max: 89, step: 0.05 }],
  defaults: { view: 'block', n1: 1.5, n2: 1, angle: 30 },
  view: { target: [0, 0, 0], distance: 17, yaw: 0, pitch: 1.0 },
  measure: (_s, p) => {
    const c = criticalAngle(p.n1, p.n2), t = snell(p.n1, p.n2, p.angle * DEG), R = fresnel(p.n1, p.n2, p.angle * DEG);
    const rows = [{ label: 'Critical angle', value: c === null ? 'None: n₁ must exceed n₂' : q(c / DEG, '°', 4), raw: c === null ? NaN : c / DEG, tone: 'good' as const }, { label: 'Behaviour', value: t === null ? 'Total internal reflection' : 'Partly refracted out' }, { label: 'Refracted angle', value: t === null ? '—' : q(t / DEG, '°', 4) }, { label: 'Reflected fraction', value: q(R * 100, '%', 4), raw: R }];
    if (p.view === 'fiber') { const bounces = guideReflections(2 * FL, FH, Math.max(p.angle, 0.5) * DEG); rows.push({ label: 'Reflections along the guide', value: String(bounces) }, { label: 'Power remaining at the far end', value: q(Math.pow(R, bounces) * 100, '%'), raw: Math.pow(R, bounces), tone: 'good' as const }); }
    return rows;
  },
  draw: (_s, p, g) => {
    bench(g); const a = p.angle * DEG, R = fresnel(p.n1, p.n2, a), t = snell(p.n1, p.n2, a), red: V3 = [0.15, 1, 0.45];
    if (p.view === 'block') {
      const poly: V2[] = []; for (let i = 0; i <= 48; i++) { const th = Math.PI + (i / 48) * Math.PI; poly.push([Math.cos(th) * 4.2, Math.sin(th) * 4.2]); }
      prismMesh(g, 'semi', poly, 0.05, 1.05, [0.55, 0.75, 1]); g.pick('block', W([0, -3]), 1);
      // The ray enters radially through the curved face, so it does not bend there.
      const src: V2 = [-5.8 * Math.sin(a), -5.8 * Math.cos(a)];
      laser(g, src, [Math.sin(a), Math.cos(a)], 'laser', red, true); g.pick('laser', W(src), 1, true);
      beam(g, [W(src), W([0, 0])], red); beam(g, [W([0, 0]), W([5.8 * Math.sin(a), -5.8 * Math.cos(a)])], red, t === null ? 1 : clamp(0.1 + R, 0, 1));
      if (t !== null) beam(g, [W([0, 0]), W([5.5 * Math.sin(t), 5.5 * Math.cos(t)])], red, clamp(0.15 + 1 - R, 0, 1));
      g.dashed(W([0, -3.8]), W([0, 3.8]), [0.7, 0.8, 1], 0.2, 1.2, 0.75);
      if (p.angle > 1) { arc(g, [0, 0], -Math.PI / 2, -Math.PI / 2 - a, 1.3, [1, 0.75, 0.35], `θ₁ ${p.angle.toFixed(2)}°`); if (t !== null) arc(g, [0, 0], Math.PI / 2, Math.PI / 2 - t, 1.6, [0.45, 0.9, 1], `θ₂ ${(t / DEG).toFixed(1)}°`); }
      const c = criticalAngle(p.n1, p.n2); if (c !== null) { const e: V2 = [-3.6 * Math.sin(c), -3.6 * Math.cos(c)]; g.dashed(W([0, 0]), W(e), [1, 0.5, 0.7], 0.15, 1.5, 0.9); g.label(W([e[0] * 1.1, e[1] * 1.1]), `critical ${(c / DEG).toFixed(1)}°`, 'dim'); }
    } else {
      prismMesh(g, 'guide', [[-FL, -FH], [FL, -FH], [FL, FH], [-FL, FH]], 0.1, 1.0, [0.55, 0.75, 1]); g.pick('block', W([0, FH]), 1);
      // Angle from the wall normal inside the guide; the ray starts on the axis at the entry face.
      let x = -FL, y = 0, dy = 1, power = 1; const dx = Math.tan(a);
      laser(g, [-FL - 0.1 - Math.sin(a) * 0.4, -Math.cos(a) * 0.4], [Math.sin(a), Math.cos(a)], 'laser', red);
      for (let i = 0; i < 80 && x < FL && power > 0.02; i++) {
        const toWall = (dy > 0 ? FH - y : y + FH), nx = Math.min(FL, x + toWall * dx), frac = dx > 1e-6 ? (nx - x) / (toWall * dx) : 1, ny = y + dy * toWall * frac;
        beam(g, [W([x, y]), W([nx, ny])], red, clamp(power, 0.15, 1), 2.4);
        if (nx < FL && t !== null) { beam(g, [W([nx, ny]), W([nx + Math.sin(t) * 1.8, ny + dy * Math.cos(t) * 1.8])], red, clamp(power * (1 - R), 0.08, 0.8), 1.6); power *= R; }
        x = nx; y = ny; dy = -dy; if (dx < 0.02) break;
      }
      g.label(W([0, FH + 1]), t === null ? 'trapped: every reflection is total' : 'leaking at each reflection', 'measure');
    }
    g.label(W([6, 3.8]), `outside n₂ = ${p.n2.toFixed(3)}`, 'name'); g.label(W([-6, -3.8]), `inside n₁ = ${p.n1.toFixed(3)}`, 'name');
  },
  drag: { plane: 'xz', move: (_id, pt, _s, _p, set) => set({ angle: +clamp(Math.atan2(Math.abs(pt[0]), Math.max(0.01, pt[2])) / DEG, 0, 89).toFixed(2) }) },
  inspect: (id, _s, p) => ({ title: id === 'laser' ? 'Laser' : 'Dielectric', rows: [{ label: 'n₁', value: fmt(p.n1, 4) }, { label: 'n₂', value: fmt(p.n2, 4) }, { label: 'Angle', value: q(p.angle, '°') }] }),
  chart: (_s, p) => { const pts: [number, number][] = []; for (let a = 0; a <= 89; a += 0.5) pts.push([a, fresnel(p.n1, p.n2, a * DEG)]); return { title: 'Reflectance against angle', x: 'θ₁ (°)', y: 'R', series: [{ name: 'R', pts }], marker: [p.angle, fresnel(p.n1, p.n2, p.angle * DEG)] }; },
  equations: [{ title: 'Critical angle', tex: '\\theta_c=\\arcsin\\!\\left(\\dfrac{n_2}{n_1}\\right),\\qquad n_1>n_2', vars: [['\\theta_c', 'incidence beyond which nothing is transmitted', '°'], ['n_1', 'index on the incoming side', '—'], ['n_2', 'index on the far side', '—']] }, { title: 'Snell’s law', tex: 'n_1\\sin\\theta_1=n_2\\sin\\theta_2', vars: [['\\theta', 'angle from the normal', '°']] }],
  assumptions: ['Ideal smooth surfaces and no absorption.', 'Evanescent waves and entry-face losses are ignored.', 'The light guide is a flat slab, not a cylindrical fibre.'],
  learn: { observe: 'The escaping ray flattens toward the surface and vanishes, leaving a full-strength reflection.', law: 'Snell’s law has no solution once sin θ₂ would exceed 1.', variables: 'The ratio n₂/n₁ sets the critical angle.', why: 'No refracted direction can keep the wavefronts matched, so all the power reflects.', world: 'Optical fibres carry internet traffic this way, and diamonds sparkle because of their small critical angle.' },
  whatIfs: [{ label: 'What if it were diamond?', note: 'Critical angle about 24°.', apply: () => ({ n1: 2.417 }) }, { label: 'What if it were under water?', note: 'The critical angle rises.', apply: () => ({ n2: 1.333 }) }, { label: 'What if you looked at a light guide?', note: 'Light trapped by repeated reflection.', apply: () => ({ view: 'fiber', angle: 70 }) }],
  challenge: { title: 'Right at the edge', prompt: 'Set the angle just past the critical angle: within 0.5° above it.', check: (_s, p) => { const c = criticalAngle(p.n1, p.n2), d = c === null ? NaN : p.angle - c / DEG; return { pass: d >= 0 && d <= 0.5, status: c === null ? 'Choose n₁ greater than n₂.' : d < 0 ? 'Light still escapes: increase the angle.' : `${d.toFixed(2)}° past the critical angle` }; } },
});
