import { defineExperiment, Params } from '../../../engine/simulation/types';
import { travelling, resultant, wavelength, modeFrequency, modeWavelength, standing, pulse, doppler, machAngle, Ends } from '../physics/waves';
import { Scene, SURF } from '../../../engine/renderer/scene';
import { V3, clamp, DEG } from '../../../engine/math/vec';
import { rng } from '../../../engine/math/rng';
import { fmt, q } from '../../../utils/format';

const CYAN: V3 = [0.25, 0.9, 0.88], VIOLET: V3 = [0.6, 0.45, 1], AMBER: V3 = [1, 0.68, 0.3];
const chamber = (g: Scene, floor = -3.2) => { g.studio(); g.tint = [0.2, 0.85, 0.9]; g.floor(floor, 30, [0.012, 0.025, 0.035], [0.1, 0.55, 0.6]); };
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ───────────────────────────────────────── 1. Wave explorer
const jitter = (() => { const r = rng(5); return Array.from({ length: 63 * 5 * 3 }, () => (r() - 0.5) * 0.09); })();
export const waveExplorer = defineExperiment<{ t: number }>({
  id: 'wave-explorer', lab: 'waves', name: 'Wave Explorer', blurb: 'Watch particles oscillate in place while a transverse or longitudinal wave travels.',
  params: [
    { key: 'mode', label: 'Wave type', type: 'select', options: [{ value: 'transverse', label: 'Transverse' }, { value: 'longitudinal', label: 'Longitudinal (sound-like)' }] },
    { key: 'A', label: 'Amplitude', type: 'range', unit: 'm', min: 0, max: 1.2, step: 0.01 },
    { key: 'f', label: 'Frequency', type: 'range', unit: 'Hz', min: 0.1, max: 3, step: 0.05 },
    { key: 'lambda', label: 'Wavelength', type: 'range', unit: 'm', min: 1.5, max: 10, step: 0.1 },
    { key: 'phase', label: 'Phase', type: 'range', unit: '°', min: 0, max: 360, step: 5 },
    { key: 'tracer', label: 'Highlight one particle', type: 'toggle' },
  ],
  defaults: { mode: 'transverse', A: 0.8, f: 0.7, lambda: 5, phase: 0, tracer: true },
  view: { target: [0, 0, 0], distance: 17, yaw: 0.22, pitch: 0.24 },
  clock: { dt: 0.005, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m. Slow, large waves chosen so the motion is visible.',
  init: () => ({ t: 0 }), step: (s, _p, dt) => { s.t += dt; },
  measure: (s, p) => {
    const A = p.mode === 'longitudinal' ? Math.min(p.A, p.lambda / 7) : p.A, y = travelling(0, s.t, A, p.f, p.lambda, p.phase * DEG);
    return [
      { label: 'Wave speed v = fλ', value: q(p.f * p.lambda, 'm/s', 4), raw: p.f * p.lambda, tone: 'good' },
      { label: 'Period T = 1/f', value: q(1 / p.f, 's'), raw: 1 / p.f }, { label: 'Wavenumber k', value: q((2 * Math.PI) / p.lambda, 'rad/m') }, { label: 'Angular frequency ω', value: q(2 * Math.PI * p.f, 'rad/s') },
      { label: 'Tracer displacement', value: q(y, 'm'), raw: y }, { label: 'Peak particle speed 2πfA', value: q(2 * Math.PI * p.f * A, 'm/s') },
      ...(A < p.A ? [{ label: 'Note', value: `Amplitude limited to ${fmt(A)} m so particle layers do not cross`, tone: 'warn' as const }] : []),
    ];
  },
  draw: (s, p, g) => {
    chamber(g);
    const long = p.mode === 'longitudinal', A = long ? Math.min(p.A, p.lambda / 7) : p.A;
    let tracer: V3 = [0, 0, 0];
    for (let i = 0; i < 63; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < (long ? 3 : 1); k++) {
      const x0 = -9.3 + i * 0.3, z = (j - 2) * 0.55, d = travelling(x0, s.t, A, p.f, p.lambda, p.phase * DEG);
      const n = (i * 15 + j * 3 + k) % jitter.length;
      const pos: V3 = long ? [x0 + d + jitter[n], (k - 1) * 0.55 + jitter[(n + 7) % jitter.length], z] : [x0, d, z];
      // Colour: density (−∂d/∂x) for sound-like waves, displacement for transverse ones.
      const level = long ? 0.5 - 0.5 * Math.cos(2 * Math.PI * (x0 / p.lambda - p.f * s.t) + p.phase * DEG) * Math.sign(A) : 0.5 + d / (2 * Math.max(A, 0.01));
      const col = mix([0.12, 0.2, 0.7], CYAN, clamp(level, 0, 1));
      const isT = p.tracer && i === 31 && j === 4 && (long ? k === 1 : true);
      if (isT) tracer = pos;
      g.sphere(pos, isT ? 0.2 : long ? 0.075 : 0.11, { color: isT ? AMBER : col, emissive: isT ? 0.9 : 0.25 + 0.4 * clamp(level, 0, 1), metal: 0.3, rough: 0.35 }, isT ? { id: 'tracer', pick: 0.5 } : undefined);
    }
    const crest = ((((0.25 - p.phase / 360 + p.f * s.t) * p.lambda) % p.lambda) + p.lambda) % p.lambda;
    const x1 = crest - p.lambda;
    g.measureLine([x1, long ? 1.35 : A + 0.55, 0], [x1 + p.lambda, long ? 1.35 : A + 0.55, 0], `λ = ${fmt(p.lambda)} m`);
    g.arrow([-7.5, -2.2, 0], [-7.5 + clamp(p.f * p.lambda * 0.45, 0.3, 14), -2.2, 0], AMBER, 0.05, `v = ${fmt(p.f * p.lambda)} m/s`);
    if (p.tracer) { if (long) g.line([-9.3 + 31 * 0.3 - A, 0.35, 1.1], [-9.3 + 31 * 0.3 + A, 0.35, 1.1], AMBER, 3, 0.9); else g.line([tracer[0], -A, 1.1], [tracer[0], A, 1.1], AMBER, 3, 0.9); }
    if (long) g.label([0, -1.5, 1.4], 'bright = compression · dim = rarefaction', 'dim');
  },
  inspect: (_id, s, p) => ({ title: 'Tracer particle', rows: [{ label: 'Rest position', value: '0 m' }, { label: 'Displacement now', value: q(travelling(0, s.t, p.A, p.f, p.lambda, p.phase * DEG), 'm') }], note: 'It oscillates about one spot. Energy travels; matter does not.' }),
  chart: (s, p) => { const pts: [number, number][] = []; for (let x = -9; x <= 9.01; x += 0.2) pts.push([x, travelling(x, s.t, p.A, p.f, p.lambda, p.phase * DEG)]); return { title: 'Displacement along the wave', x: 'x (m)', y: 'displacement (m)', series: [{ name: 'y(x, t)', pts }], marker: [0, travelling(0, s.t, p.A, p.f, p.lambda, p.phase * DEG)] }; },
  equations: [{ title: 'Travelling sinusoidal wave', tex: 'y(x,t)=A\\sin\\!\\left(2\\pi\\left(\\tfrac{x}{\\lambda}-ft\\right)+\\varphi\\right)', vars: [['A', 'amplitude', 'm'], ['\\lambda', 'wavelength', 'm'], ['f', 'frequency', 'Hz'], ['\\varphi', 'phase', 'rad']] }, { title: 'Wave relation', tex: 'v=f\\lambda', vars: [['v', 'speed of the wave pattern', 'm/s']] }],
  assumptions: ['Linear, lossless wave in one direction.', 'Frequency and wavelength are set independently here, so the implied medium changes with them. The next experiment fixes the medium.', 'Longitudinal particles carry small random offsets for visibility.'],
  learn: { observe: 'A pattern moving sideways while each particle only moves back and forth around its own spot.', law: 'The linear wave equation, with solutions that satisfy v = fλ.', variables: 'Amplitude sets how far particles move, frequency how often, wavelength the spacing of crests, phase the starting offset.', why: 'Each particle copies its neighbour’s motion slightly later. That delay makes the pattern travel.', world: 'Ripples on a rope are transverse. Sound in air is longitudinal: moving bands of high and low pressure.' },
  whatIfs: [{ label: 'What if frequency doubled?', note: 'Same wavelength, twice the speed here.', apply: (p) => ({ f: Math.min(3, p.f * 2) }) }, { label: 'What if the wavelength halved?', note: 'Crests pack closer.', apply: (p) => ({ lambda: Math.max(1.5, p.lambda / 2) }) }, { label: 'What if it were a sound wave?', note: 'Switch to longitudinal motion.', apply: (p) => ({ mode: p.mode === 'transverse' ? 'longitudinal' : 'transverse' }) }],
  challenge: { title: 'Six metres per second', prompt: 'Make the wave travel at 6.0 m/s (±0.05) with a frequency of at least 1.5 Hz.', check: (_s, p) => ({ pass: Math.abs(p.f * p.lambda - 6) <= 0.05 && p.f >= 1.5, status: `v = ${(p.f * p.lambda).toFixed(2)} m/s at ${p.f.toFixed(2)} Hz` }) },
});

// ───────────────────────────────────────── 2. Frequency & wavelength
const MEDIA: Record<string, number> = { air: 343, helium: 1007, water: 1481, steel: 5960 };
export const frequencyExp = defineExperiment<{ t: number }>({
  id: 'frequency-wavelength', lab: 'waves', name: 'Frequency & Wavelength', blurb: 'The medium fixes the speed; compare wavelengths of the same note in two materials.',
  params: [
    { key: 'medium', label: 'Medium', type: 'select', expand: (v) => (MEDIA[v] ? { speed: MEDIA[v] } : {}), options: [{ value: 'air', label: 'Air, 20 °C' }, { value: 'helium', label: 'Helium' }, { value: 'water', label: 'Fresh water' }, { value: 'steel', label: 'Steel (longitudinal)' }, { value: 'custom', label: 'Custom' }] },
    { key: 'speed', label: 'Wave speed', type: 'range', unit: 'm/s', min: 100, max: 6000, step: 1, when: (p) => p.medium === 'custom' },
    { key: 'f', label: 'Frequency', type: 'range', unit: 'Hz', min: 50, max: 2000, step: 0.1, log: true },
    { key: 'A', label: 'Drawn amplitude', type: 'range', unit: '', min: 0.1, max: 1, step: 0.05 },
  ],
  defaults: { medium: 'water', speed: 1481, f: 300, A: 0.7 },
  view: { target: [0, 0, 0], distance: 18, yaw: 0.12, pitch: 0.18 },
  clock: { dt: 0.00002, rate: 0.0025, unit: 's', format: (t) => `${(t * 1000).toFixed(2)} ms (slow motion ×1/400)` },
  scaleNote: 'The window spans 20 m. Time is slowed 400 times. Both traces share frequency; only the speed differs.',
  init: () => ({ t: 0 }), step: (s, _p, dt) => { s.t += dt; },
  measure: (_s, p) => [
    { label: 'Wavelength λ = v/f', value: q(wavelength(p.speed, p.f), 'm', 4), raw: wavelength(p.speed, p.f), tone: 'good' }, { label: 'Wave speed in medium', value: q(p.speed, 'm/s', 4), raw: p.speed }, { label: 'Frequency', value: q(p.f, 'Hz', 4), raw: p.f }, { label: 'Period', value: q(1000 / p.f, 'ms', 4) },
    { label: 'Wavelength of same note in air', value: q(wavelength(343, p.f), 'm', 4), raw: wavelength(343, p.f) }, { label: 'Ratio to air', value: q(p.speed / 343, '×') },
  ],
  draw: (s, p, g) => {
    chamber(g, -4);
    for (const [row, speed, col, name] of [[1.7, p.speed, CYAN, `selected medium · ${fmt(p.speed, 4)} m/s`], [-1.7, 343, VIOLET, 'reference: air · 343 m/s']] as [number, number, V3, string][]) {
      const L = speed / p.f, pts: V3[] = [];
      for (let i = 0; i <= 600; i++) { const x = -10 + (i / 30), y = row + travelling(x, s.t, p.A, p.f, L); pts.push([x, y, 0]); if (i % 6 === 0) { g.sphere([x, y, 0], 0.09, { color: col, emissive: 0.7 }); g.line([x, row, 0], [x, y, 0], col, 1, 0.22); } }
      g.polyline(pts, col, Math.min(3, 1 + L), 0.85, true);
      g.line([-10, row, 0], [10, row, 0], [0.45, 0.6, 0.8], 1, 0.25);
      g.label([-8, row + 1.15, 0], name, 'name');
      if (L <= 19) g.measureLine([-L / 2, row - 1.05, 0.2], [L / 2, row - 1.05, 0.2], `λ = ${fmt(L)} m`, col); else g.label([0, row - 1.05, 0], `λ = ${fmt(L)} m (wider than the window)`, 'measure');
    }
    g.pick('wave', [0, 1.7, 0], 1.5);
  },
  inspect: (_id, _s, p) => ({ title: 'Selected wave', rows: [{ label: 'Speed', value: q(p.speed, 'm/s', 4) }, { label: 'Wavelength', value: q(p.speed / p.f, 'm', 4) }], note: 'Crossing into a new medium keeps the frequency and changes the wavelength.' }),
  chart: (_s, p) => { const a: [number, number][] = [], b: [number, number][] = []; for (let f = 100; f <= 2000; f += 25) { a.push([f, p.speed / f]); b.push([f, 343 / f]); } return { title: 'Wavelength against frequency', x: 'f (Hz)', y: 'λ (m)', series: [{ name: 'medium', pts: a }, { name: 'air', pts: b, dashed: true }], marker: p.f >= 100 ? [p.f, p.speed / p.f] : undefined }; },
  equations: [{ title: 'Wave relation', tex: 'v=f\\lambda\;\\Rightarrow\;\\lambda=\\dfrac{v}{f}', vars: [['v', 'speed, set by the medium', 'm/s'], ['f', 'frequency, set by the source', 'Hz'], ['\\lambda', 'resulting wavelength', 'm']] }],
  assumptions: ['Non-dispersive media: speed does not depend on frequency.', 'Typical room-temperature sound speeds.', 'Displacement is drawn sideways for readability although sound is longitudinal.'],
  learn: { observe: 'One frequency producing different wavelengths in different materials.', law: 'v = fλ with the speed fixed by the medium’s stiffness and density.', variables: 'Raising frequency shortens the wavelength. A faster medium lengthens it.', why: 'During one period the wave advances exactly one wavelength, so faster waves get farther.', world: 'Breathing helium raises the voice’s resonant frequencies because sound travels about three times faster in it.' },
  whatIfs: [{ label: 'What if frequency doubled?', note: 'Wavelength halves.', apply: (p) => ({ f: Math.min(2000, p.f * 2) }) }, { label: 'What if the medium were air?', note: 'Shorter waves at the same pitch.', apply: () => ({ medium: 'air', speed: 343 }) }, { label: 'What if the medium were steel?', note: 'Far longer waves.', apply: () => ({ medium: 'steel', speed: 5960 }) }],
  challenge: { title: 'A 78 cm wave', prompt: 'In air, tune the frequency until the wavelength is 0.780 m (±0.002 m).', check: (_s, p) => ({ pass: p.speed === 343 && Math.abs(343 / p.f - 0.78) <= 0.002, status: p.speed !== 343 ? 'Select air first.' : `λ = ${(343 / p.f).toFixed(4)} m` }) },
});

// ───────────────────────────────────────── 3. Interference
export function interferenceAt(p: Params, x: number, z: number) {
  const k = (2 * Math.PI * p.f) / p.v, s1 = -p.d / 2, s2 = p.d / 2;
  const r1 = Math.hypot(x - s1, z), r2 = Math.hypot(x - s2, z), a1 = p.A / Math.sqrt(Math.max(r1, 1)), a2 = p.A2 / Math.sqrt(Math.max(r2, 1));
  const dphi = k * (r1 - r2) - p.phase * DEG;
  return { r1, r2, a1, a2, k, dphi, amp: resultant(a1, a2, dphi), y: (t: number) => a1 * Math.sin(k * r1 - 2 * Math.PI * p.f * t) + a2 * Math.sin(k * r2 - 2 * Math.PI * p.f * t + p.phase * DEG) };
}
const NX = 150, NZ = 110, HX = 10, HZ = 7.5;
const surfIdx = (() => { const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6); let n = 0; for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; idx.set([a, a + NX, a + 1, a + 1, a + NX, a + NX + 1], n); n += 6; } return idx; })();
export const interference = defineExperiment<{ t: number }>({
  id: 'interference', lab: 'waves', name: 'Wave Interference', blurb: 'Two coherent sources on a ripple tank. Move the probe through bright and quiet regions.',
  params: [
    { key: 'f', label: 'Frequency', type: 'range', unit: 'Hz', min: 0.3, max: 2.5, step: 0.05 }, { key: 'v', label: 'Wave speed', type: 'range', unit: 'm/s', min: 1, max: 6, step: 0.1 },
    { key: 'd', label: 'Source separation', type: 'range', unit: 'm', min: 0, max: 8, step: 0.1 }, { key: 'A', label: 'Amplitude of source 1', type: 'range', unit: 'm', min: 0, max: 0.8, step: 0.02 }, { key: 'A2', label: 'Amplitude of source 2', type: 'range', unit: 'm', min: 0, max: 0.8, step: 0.02 },
    { key: 'phase', label: 'Phase of source 2', type: 'range', unit: '°', min: 0, max: 360, step: 1 },
    { key: 'px', label: 'Probe x', type: 'range', unit: 'm', min: -9, max: 9, step: 0.05 }, { key: 'pz', label: 'Probe distance', type: 'range', unit: 'm', min: -7, max: 7, step: 0.05, hint: 'Drag the probe on the water.' },
  ],
  defaults: { f: 1, v: 2.4, d: 4, A: 0.45, A2: 0.45, phase: 180, px: 0, pz: 3.5 },
  view: { target: [0, -0.4, 0.6], distance: 18.5, yaw: 0.25, pitch: 0.75 },
  clock: { dt: 0.01, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m. Amplitude falls as 1/√r, as for circular waves.',
  init: () => ({ t: 0 }), step: (s, _p, dt) => { s.t += dt; },
  measure: (s, p) => {
    const k = interferenceAt(p, p.px, p.pz), rel = k.a1 + k.a2 > 0 ? k.amp / (k.a1 + k.a2) : 0;
    return [
      { label: 'At the probe', value: rel > 0.95 ? 'Constructive' : rel < 0.2 ? 'Destructive' : 'Partial', tone: rel > 0.95 ? 'good' : rel < 0.2 ? 'warn' : undefined },
      { label: 'Resultant amplitude', value: q(k.amp, 'm'), raw: k.amp }, { label: 'Fraction of maximum possible', value: q(rel * 100, '%'), raw: rel },
      { label: 'Wavelength', value: q(p.v / p.f, 'm'), raw: p.v / p.f }, { label: 'Distance to source 1 / 2', value: `${fmt(k.r1)} / ${fmt(k.r2)} m` },
      { label: 'Path difference', value: q(Math.abs(k.r1 - k.r2), 'm'), raw: Math.abs(k.r1 - k.r2) }, { label: 'Path difference in wavelengths', value: fmt(Math.abs(k.r1 - k.r2) / (p.v / p.f)) },
      { label: 'Displacement now', value: q(k.y(s.t), 'm'), raw: k.y(s.t) },
    ];
  },
  draw: (s, p, g) => {
    chamber(g, -2.6);
    const n = NX * NZ, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), h = new Float32Array(n);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const o = j * NX + i, x = -HX + (2 * HX * i) / (NX - 1), z = -HZ + (2 * HZ * j) / (NZ - 1), y = interferenceAt(p, x, z).y(s.t);
      h[o] = y; pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
      const t = clamp(y / Math.max(0.05, p.A + p.A2), -1, 1);
      const c = t > 0 ? mix([0.012, 0.05, 0.16], [0.2, 0.95, 0.9], t) : mix([0.012, 0.05, 0.16], [0.22, 0.04, 0.45], -t);
      col.set(c, o * 3);
    }
    const dx = (2 * HX) / (NX - 1), dz = (2 * HZ) / (NZ - 1);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const o = j * NX + i, ex = (h[i < NX - 1 ? o + 1 : o] - h[i > 0 ? o - 1 : o]) / (2 * dx), ez = (h[j < NZ - 1 ? o + NX : o] - h[j > 0 ? o - NX : o]) / (2 * dz), l = Math.hypot(ex, 1, ez);
      nor[o * 3] = -ex / l; nor[o * 3 + 1] = 1 / l; nor[o * 3 + 2] = -ez / l;
    }
    g.custom('ripple', { positions: pos, normals: nor, colors: col, indices: surfIdx }, { color: [1, 1, 1], surface: SURF.vertex, emissive: 0.42, rough: 0.28, metal: 0.1 });
    for (const [x, name, c] of [[-p.d / 2, 'S1', AMBER], [p.d / 2, 'S2', VIOLET]] as [number, string, V3][]) { g.cylinder([x, -0.2, 0], [x, 1.25, 0], 0.09, { color: [0.75, 0.8, 0.9], metal: 0.9, rough: 0.2 }); g.sphere([x, 1.35, 0], 0.22, { color: c, emissive: 1.1 }, { id: name }); g.label([x, 1.85, 0], name, 'name'); }
    const probe: V3 = [p.px, 1.55, p.pz];
    g.line([p.px, -0.9, p.pz], probe, [1, 1, 1], 1.5, 0.8); g.sphere(probe, 0.22, { color: [1, 1, 1], emissive: 0.6 }, { id: 'probe', drag: true, pick: 0.6 });
    g.line([-p.d / 2, 1.35, 0], probe, AMBER, 1.2, 0.65); g.line([p.d / 2, 1.35, 0], probe, VIOLET, 1.2, 0.65);
    g.label([p.px, 2.1, p.pz], `probe · amplitude ${fmt(interferenceAt(p, p.px, p.pz).amp)} m`, 'measure');
  },
  drag: { plane: 'xz', move: (_id, pt, _s, _p, set) => set({ px: Math.round(clamp(pt[0], -9, 9) * 20) / 20, pz: Math.round(clamp(pt[2], -7, 7) * 20) / 20 }) },
  inspect: (id, s, p) => id === 'probe' ? { title: 'Probe', rows: [{ label: 'Amplitude', value: q(interferenceAt(p, p.px, p.pz).amp, 'm') }, { label: 'Displacement', value: q(interferenceAt(p, p.px, p.pz).y(s.t), 'm') }] } : { title: id === 'S1' ? 'Source 1' : 'Source 2', rows: [{ label: 'Frequency', value: q(p.f, 'Hz') }, { label: 'Phase', value: q(id === 'S1' ? 0 : p.phase, '°') }] },
  chart: (_s, p) => { const pts: [number, number][] = []; for (let x = -9; x <= 9.001; x += 0.15) pts.push([x, interferenceAt(p, x, p.pz).amp]); return { title: 'Amplitude along a line through the probe', x: 'x (m)', y: 'amplitude (m)', series: [{ name: 'resultant', pts }], marker: [p.px, interferenceAt(p, p.px, p.pz).amp] }; },
  equations: [
    { title: 'Superposition', tex: 'y=\\dfrac{A_1}{\\sqrt{r_1}}\\sin(kr_1-\\omega t)+\\dfrac{A_2}{\\sqrt{r_2}}\\sin(kr_2-\\omega t+\\varphi)', vars: [['r', 'distance from a source (clamped to ≥ 1 m for amplitude)', 'm'], ['k', '2π/λ', 'rad/m'], ['\\omega', '2πf', 'rad/s']] },
    { title: 'Resultant amplitude', tex: 'A^2=a_1^2+a_2^2+2a_1a_2\\cos\\big(k(r_1-r_2)-\\varphi\\big)', vars: [['a', 'each wave’s amplitude at the point', 'm']] },
  ],
  assumptions: ['Two coherent point sources, linear superposition.', 'No reflections from the tank walls.', 'The 1/√r law is clamped within 1 m of a source.'],
  learn: { observe: 'Fixed lanes of large motion separated by lanes that stay nearly still.', law: 'The principle of superposition: displacements add.', variables: 'Wavelength and separation set the spacing of the lanes; the phase offset rotates the whole pattern.', why: 'Where the two waves arrive in step they reinforce; half a cycle apart they cancel. The path difference decides which.', world: 'Noise-cancelling headphones, thin-film colours and radio antenna arrays all rely on interference.' },
  whatIfs: [{ label: 'What if the sources were in phase?', note: 'The centre line turns constructive.', apply: () => ({ phase: 0 }) }, { label: 'What if frequency doubled?', note: 'Twice as many fringes.', apply: (p) => ({ f: Math.min(2.5, p.f * 2) }) }, { label: 'What if the sources moved closer?', note: 'Wider fringes.', apply: (p) => ({ d: p.d / 2 }) }],
  challenge: { title: 'Constructive at the probe', prompt: 'With both sources on and separated, get at least 99 % of the maximum possible amplitude at the probe.', check: (_s, p) => { const k = interferenceAt(p, p.px, p.pz), rel = k.amp / Math.max(1e-9, k.a1 + k.a2); return { pass: p.A >= 0.1 && p.A2 >= 0.1 && p.d >= 1 && rel >= 0.99, status: `${(rel * 100).toFixed(1)} % of maximum` }; } },
});

// ───────────────────────────────────────── 4. Standing waves and reflection
const SL = 16;
export const standingExp = defineExperiment<{ t: number }>({
  id: 'standing-waves', lab: 'waves', name: 'Standing Waves', blurb: 'Build harmonics from a wave and its reflection, or send a single pulse at an end.',
  params: [
    { key: 'show', label: 'Demonstration', type: 'select', reset: true, options: [{ value: 'modes', label: 'Harmonics' }, { value: 'pulse', label: 'Pulse reflection' }] },
    { key: 'ends', label: 'Far end', type: 'select', reset: true, options: [{ value: 'fixed', label: 'Fixed' }, { value: 'open', label: 'Free' }] },
    { key: 'n', label: 'Harmonic number', type: 'range', unit: '', min: 1, max: 8, step: 1, when: (p) => p.show === 'modes' },
    { key: 'L', label: 'String length', type: 'range', unit: 'm', min: 0.25, max: 2, step: 0.005 }, { key: 'v', label: 'Wave speed', type: 'range', unit: 'm/s', min: 50, max: 600, step: 1 },
    { key: 'A', label: 'Drawn amplitude', type: 'range', unit: '', min: 0.2, max: 1.4, step: 0.05 }, { key: 'parts', label: 'Show incident and reflected waves', type: 'toggle' },
  ],
  defaults: { show: 'modes', ends: 'fixed', n: 3, L: 0.65, v: 220, A: 0.9, parts: true },
  view: { target: [0, 0, 0], distance: 19, yaw: 0.14, pitch: 0.18 },
  // One real second shows 0.6 oscillation periods of the selected mode (or crosses 0.3 lengths).
  clock: { dt: (p) => (p.show === 'modes' ? 1 / modeFrequency(p.n, p.v, p.L, p.ends as Ends) / 200 : p.L / p.v / 400), rate: (p) => (p.show === 'modes' ? 0.6 / modeFrequency(p.n, p.v, p.L, p.ends as Ends) : (0.35 * p.L) / p.v), unit: 's', format: (t) => `${(t * 1000).toFixed(3)} ms (slow motion)` },
  scaleNote: 'The string is drawn 16 units long whatever its real length. Time is heavily slowed.',
  init: () => ({ t: 0 }),
  step: (s, p, dt) => { s.t += dt; if (p.show === 'pulse' && s.t * p.v > p.L * 2.4) s.t = 0; },
  measure: (_s, p) => {
    const ends = p.ends as Ends;
    if (p.show === 'pulse') return [{ label: 'Reflection at the far end', value: ends === 'fixed' ? 'Pulse returns inverted' : 'Pulse returns upright', tone: 'good' }, { label: 'Travel time down the string', value: q((p.L / p.v) * 1000, 'ms') }, { label: 'Wave speed', value: q(p.v, 'm/s') }];
    const f = modeFrequency(p.n, p.v, p.L, ends), l = modeWavelength(p.n, p.L, ends);
    return [{ label: 'Frequency of this mode', value: q(f, 'Hz', 5), raw: f, tone: 'good' }, { label: 'Wavelength', value: q(l, 'm', 4), raw: l }, { label: 'Fundamental', value: q(modeFrequency(1, p.v, p.L, ends), 'Hz', 5) }, { label: 'Harmonic of the fundamental', value: `${ends === 'fixed' ? p.n : 2 * p.n - 1}×` }, { label: 'Nodes', value: String(ends === 'fixed' ? p.n + 1 : p.n), raw: ends === 'fixed' ? p.n + 1 : p.n }, { label: 'Antinodes', value: String(p.n) }];
  },
  draw: (s, p, g) => {
    chamber(g, -3.4);
    const ends = p.ends as Ends, lam = modeWavelength(p.n, p.L, ends), f = modeFrequency(p.n, p.v, p.L, ends);
    const at = (x: number) => (p.show === 'modes' ? standing(x, s.t, p.A / 2, lam, f) : pulse(x, s.t, p.v, p.L, ends === 'fixed'));
    const main: V3[] = [], inc: V3[] = [], ref: V3[] = [], gain = p.show === 'pulse' ? p.A * 1.4 : 1;
    for (let i = 0; i <= 320; i++) { const u = i / 320, w = at(u * p.L), X = -SL / 2 + u * SL; main.push([X, w.total * gain, 0]); inc.push([X, w.incident * gain, -0.01]); ref.push([X, w.reflected * gain, -0.02]); if (i % 4 === 0) g.sphere([X, w.total * gain, 0], 0.085, { color: CYAN, emissive: 0.55 }); }
    if (p.parts) { g.polyline(inc, AMBER, 1.3, 0.6, true); g.polyline(ref, VIOLET, 1.3, 0.6, true); g.label([-5.5, -p.A - 0.9, 0], 'amber: incident (→)   violet: reflected (←)', 'dim'); }
    g.polyline(main, CYAN, 3.5, 0.95, true);
    g.line([-SL / 2, 0, 0], [SL / 2, 0, 0], [0.5, 0.65, 0.85], 1, 0.25);
    const metal = { color: [0.35, 0.4, 0.5] as V3, metal: 0.9, rough: 0.3 };
    g.box([-SL / 2 - 0.25, -1.1, 0], [0.5, 2.8, 1], metal, { id: 'near' });
    if (ends === 'fixed') g.box([SL / 2 + 0.25, -1.1, 0], [0.5, 2.8, 1], metal, { id: 'far' });
    else { g.cylinder([SL / 2, -2.5, 0], [SL / 2, 2.2, 0], 0.06, metal); g.torus([SL / 2, main[320][1], 0], 0.22, { color: [0.95, 0.7, 0.3], metal: 0.8, rough: 0.2 }); g.pick('far', [SL / 2, main[320][1], 0], 0.5); }
    if (p.show === 'modes') {
      const half = lam / 2;
      for (let k = 0; k * half <= p.L + 1e-9; k++) { const X = -SL / 2 + ((k * half) / p.L) * SL; g.sphere([X, 0, 0], 0.17, { color: [1, 0.35, 0.45], emissive: 0.8 }); if (k < 5 || p.n < 5) g.label([X, -0.55, 0.4], 'node', 'dim'); const a = (k + 0.5) * half; if (a <= p.L + 1e-9) { const Xa = -SL / 2 + (a / p.L) * SL; g.dashed([Xa, -p.A, 0], [Xa, p.A, 0], [0.45, 0.7, 1], 0.18, 1, 0.45); } }
      g.measureLine([-SL / 2, p.A + 0.9, 0], [-SL / 2 + Math.min(1, lam / p.L) * SL, p.A + 0.9, 0], lam <= p.L ? `λ = ${fmt(lam)} m` : `L = ${fmt(p.L)} m (λ = ${fmt(lam)} m)`);
    }
  },
  inspect: (id, _s, p) => ({ title: id === 'near' ? 'Driven end' : 'Far end', rows: [{ label: 'Boundary', value: id === 'near' || p.ends === 'fixed' ? 'Fixed: displacement is zero' : 'Free: slope is zero' }] }),
  chart: (_s, p) => { const pts: [number, number][] = []; for (let n = 1; n <= 8; n++) pts.push([n, modeFrequency(n, p.v, p.L, p.ends as Ends)]); return { title: 'Allowed frequencies', x: 'mode n', y: 'f (Hz)', series: [{ name: 'f_n', pts }], marker: [p.n, modeFrequency(p.n, p.v, p.L, p.ends as Ends)] }; },
  equations: [
    { title: 'Two opposite waves make a standing wave', tex: 'A\\sin(kx-\\omega t)+A\\sin(kx+\\omega t)=2A\\sin kx\\cos\\omega t', vars: [['k', '2π/λ', 'rad/m'], ['\\omega', '2πf', 'rad/s']] },
    { title: 'Allowed modes', tex: 'f_n^{\\text{fixed}}=\\dfrac{nv}{2L},\\qquad f_n^{\\text{free end}}=\\dfrac{(2n-1)v}{4L}', vars: [['n', 'mode number', '—'], ['L', 'string length', 'm']] },
  ],
  assumptions: ['Ideal, lossless string with small amplitude and no stiffness.', 'The driven end behaves as a node.', 'Pulse reflection uses the method of images and repeats automatically.'],
  learn: { observe: 'Nodes that never move and antinodes that swing the most, with no apparent travel.', law: 'Superposition together with the boundary conditions at the two ends.', variables: 'Length and speed set the fundamental. The far end decides which multiples fit.', why: 'Only wavelengths that satisfy both ends survive repeated reflections without cancelling themselves.', world: 'Guitar strings and organ pipes sound at these frequencies, which is why shortening a string raises its pitch.' },
  whatIfs: [{ label: 'What if the far end were free?', note: 'Only odd multiples fit.', apply: (p) => ({ ends: p.ends === 'fixed' ? 'open' : 'fixed' }) }, { label: 'What if the string were half as long?', note: 'Every frequency doubles.', apply: (p) => ({ L: Math.max(0.25, p.L / 2) }) }, { label: 'What if tension raised the speed 1.5×?', note: 'Higher pitch.', apply: (p) => ({ v: Math.min(600, p.v * 1.5) }) }],
  challenge: { title: 'Tune to A2', prompt: 'Make the fundamental of a string with both ends fixed equal 110.0 Hz (±0.3 Hz) and display it (mode 1).', check: (_s, p) => { const f = modeFrequency(1, p.v, p.L, p.ends as Ends); return { pass: p.show === 'modes' && p.ends === 'fixed' && p.n === 1 && Math.abs(f - 110) <= 0.3, status: `Fundamental ${f.toFixed(2)} Hz, showing mode ${p.n}` }; } },
});

// ───────────────────────────────────────── 5. Doppler
const C_AIR = 343, INTERVAL = 0.08, X0 = -170, M = 20;
/** Arrivals from the current pass only (emission starts at t = 0). */
const heardAt = (p: Params, t: number) => doppler(p.f, C_AIR, p.vs, X0, p.ox, p.oz, t).filter((h) => h.te >= 0);
interface Dop { t: number; fronts: { te: number; x: number; hits: boolean }[]; next: number; arrivals: { at: number; te: number }[] }
export const dopplerExp = defineExperiment<Dop>({
  id: 'doppler', lab: 'waves', name: 'Doppler Effect', blurb: 'Drive a sound source past a listener, up to and beyond the speed of sound.',
  params: [
    { key: 'vs', label: 'Source speed', type: 'range', unit: 'm/s', min: 0, max: 600, step: 0.5, reset: true }, { key: 'f', label: 'Emitted frequency', type: 'range', unit: 'Hz', min: 100, max: 2000, step: 1 },
    { key: 'ox', label: 'Listener x', type: 'range', unit: 'm', min: -150, max: 150, step: 1, reset: true }, { key: 'oz', label: 'Listener offset', type: 'range', unit: 'm', min: 0, max: 100, step: 1, reset: true, hint: 'Drag the listener.' },
  ],
  defaults: { vs: 120, f: 440, ox: 60, oz: 30 },
  view: { target: [0, 0, 0], distance: 26, yaw: 0, pitch: 0.95, max: 70 },
  clock: { dt: 0.002, rate: 0.22, unit: 's' },
  scaleNote: '1 scene unit = 20 m, speed of sound 343 m/s, slow motion. Each ring stands for one crest every 0.08 s, far fewer than the real frequency.',
  init: () => ({ t: 0, fronts: [], next: 0, arrivals: [] }),
  step: (s, p, dt) => {
    s.t += dt;
    if (s.t >= s.next) { s.fronts.push({ te: s.next, x: X0 + p.vs * s.next, hits: false }); s.next += INTERVAL; if (s.fronts.length > 45) s.fronts.shift(); }
    for (const w of s.fronts) if (!w.hits && C_AIR * (s.t - w.te) >= Math.hypot(p.ox - w.x, p.oz)) {
      w.hits = true; s.arrivals.push({ at: w.te + Math.hypot(p.ox - w.x, p.oz) / C_AIR, te: w.te }); s.arrivals.sort((a, b) => a.at - b.at); if (s.arrivals.length > 4) s.arrivals.shift();
    }
    // Restart the pass once the source has left the field.
    const end = p.vs > 1 ? (360 / p.vs) : 6;
    if (s.t > Math.max(end, 1.8)) { s.t = 0; s.next = 0; s.fronts = []; s.arrivals = []; }
  },
  measure: (s, p) => {
    const heard = heardAt(p, s.t), a = s.arrivals;
    const gap = a.length > 1 ? a[a.length - 1].at - a[a.length - 2].at : 0, te = a.length > 1 ? Math.abs(a[a.length - 1].te - a[a.length - 2].te) : 0;
    return [
      { label: 'Heard frequency now', value: heard.length ? heard.map((h) => q(h.frequency, 'Hz', 4)).join(' and ') : p.vs >= C_AIR ? 'Silence: the shock has not arrived' : 'No sound has arrived yet', raw: heard[0]?.frequency ?? 0, tone: 'good' },
      { label: 'Ratio heard ÷ emitted (from ring arrivals)', value: gap > 1e-6 ? fmt(te / gap, 4) : '—', raw: gap > 1e-6 ? te / gap : 0 },
      { label: 'Limit while approaching head-on', value: p.vs < C_AIR ? q((p.f * C_AIR) / (C_AIR - p.vs), 'Hz', 4) : 'No steady limit above Mach 1' },
      { label: 'Limit while receding', value: q((p.f * C_AIR) / (C_AIR + p.vs), 'Hz', 4) }, { label: 'Mach number', value: fmt(p.vs / C_AIR), raw: p.vs / C_AIR, tone: p.vs >= C_AIR ? 'warn' : undefined },
      ...(p.vs > C_AIR ? [{ label: 'Mach cone half-angle', value: q(machAngle(C_AIR, p.vs) / DEG, '°', 4) }] : []),
    ];
  },
  draw: (s, p, g) => {
    chamber(g, -1.2);
    const sx = (X0 + p.vs * s.t) / M, o: V3 = [p.ox / M, 0, p.oz / M];
    g.dashed([-10, 0, 0], [10, 0, 0], [0.4, 0.6, 0.9], 0.4, 1, 0.4);
    for (const w of s.fronts) { const r = (C_AIR * (s.t - w.te)) / M; if (r > 0.05 && r < 24) g.circle([w.x / M, 0, 0], r, mix(CYAN, [0.2, 0.2, 0.8], clamp(r / 20, 0, 1)), 1.6, clamp(1 - r / 24, 0.05, 0.9), 'xz', 128); }
    if (Math.abs(sx) < 13) {
      g.sphere([sx, 0, 0], 0.36, { color: AMBER, emissive: 0.9, metal: 0.4 }, { id: 'source' }); g.sprite([sx, 0, 0], AMBER, 1.1, 0.45); g.label([sx, 0.9, 0], `source ${fmt(p.vs)} m/s`, 'name');
      if (p.vs > 0) g.arrow([sx + 0.4, 0, 0], [sx + 0.4 + p.vs / 150, 0, 0], AMBER, 0.05);
      if (p.vs > C_AIR) { const a = machAngle(C_AIR, p.vs); for (const side of [1, -1]) g.line([sx, 0, 0], [sx - 14 * Math.cos(a), 0, side * 14 * Math.sin(a)], [1, 0.45, 0.5], 2.2, 0.85, true); }
    }
    g.cylinder([o[0], -1.2, o[2]], [o[0], 0.3, o[2]], 0.14, { color: [0.6, 0.65, 0.8], metal: 0.8, rough: 0.3 }); g.sphere([o[0], 0.55, o[2]], 0.3, { color: [0.8, 0.85, 1], emissive: 0.35 }, { id: 'listener', drag: true, pick: 0.7 }); g.label([o[0], 1.35, o[2]], 'listener', 'name');
  },
  drag: { plane: 'xz', move: (_id, pt, _s, _p, set) => set({ ox: Math.round(clamp(pt[0] * M, -150, 150)), oz: Math.round(clamp(pt[2] * M, 0, 100)) }) },
  inspect: (id, s, p) => id === 'source' ? { title: 'Sound source', rows: [{ label: 'Position', value: q(X0 + p.vs * s.t, 'm') }, { label: 'Speed', value: q(p.vs, 'm/s') }, { label: 'Emitted frequency', value: q(p.f, 'Hz') }] } : { title: 'Listener', rows: [{ label: 'x', value: q(p.ox, 'm') }, { label: 'Offset', value: q(p.oz, 'm') }] },
  chart: (s, p) => { const pts: [number, number][] = [], end = p.vs > 1 ? Math.max(360 / p.vs, 1.8) : 6; if (p.vs >= C_AIR * 0.995) return null; for (let i = 0; i <= 120; i++) { const t = (end * i) / 120, h = doppler(p.f, C_AIR, p.vs, X0, p.ox, p.oz, t)[0]; if (h) pts.push([t, h.frequency]); } const now = heardAt(p, s.t)[0]; return { title: 'Pitch heard during one pass', x: 't (s)', y: 'Hz', series: [{ name: 'heard', pts }], marker: now ? [s.t, now.frequency] : undefined }; },
  equations: [
    { title: 'Moving source, stationary listener', tex: "f'=f\\,\\dfrac{c}{c-v_s\\cos\\theta}", vars: [["f'", 'heard frequency', 'Hz'], ['c', 'speed of sound, 343', 'm/s'], ['v_s', 'source speed', 'm/s'], ['\\theta', 'angle between velocity and the line to the listener at emission time', '—']] },
    { title: 'Mach cone', tex: '\\sin\\mu=\\dfrac{c}{v_s}\\quad(v_s>c)', vars: [['\\mu', 'cone half-angle', '°']] },
  ],
  assumptions: ['Still air, straight-line source at constant speed, stationary listener.', 'The shock wave is drawn as an ideal cone; real shocks are nonlinear.', 'The pass restarts automatically.'],
  learn: { observe: 'Rings bunch up ahead of the source and stretch out behind it.', law: 'Waves travel at a fixed speed through the air regardless of how the source moves.', variables: 'Faster sources shift pitch more. The angle to the listener sets how much applies at any moment.', why: 'Each new crest is emitted from a point closer to a listener ahead, so crests arrive closer together in time.', world: 'A siren’s drop in pitch, radar speed guns, medical ultrasound and the redshift of galaxies are all Doppler effects.' },
  whatIfs: [{ label: 'What if the source stood still?', note: 'No shift.', apply: () => ({ vs: 0 }) }, { label: 'What if it moved at Mach 1.5?', note: 'A shock cone forms.', apply: () => ({ vs: 515 }) }, { label: 'What if it moved twice as fast?', note: 'Larger shift.', apply: (p) => ({ vs: Math.min(600, p.vs * 2) }) }],
  challenge: { title: 'Raise the pitch by half', prompt: 'Choose a speed so a listener directly ahead (offset 0) hears 1.50× the emitted frequency while the source approaches, within 1 %.', check: (s, p) => { const h = heardAt(p, s.t)[0], r = h ? h.frequency / p.f : 0; return { pass: p.oz === 0 && p.vs < C_AIR && !!h && h.cos > 0.99 && Math.abs(r - 1.5) <= 0.015, status: p.oz !== 0 ? 'Set the listener offset to 0.' : h ? `Currently hearing ${r.toFixed(3)}×` : 'Waiting for sound to arrive…' }; } },
});
