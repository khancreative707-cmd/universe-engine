import { defineExperiment, Params } from '../../../engine/simulation/types';
import { SURF } from '../../../engine/renderer/scene';
import { gravitationalForce, sphereRadius } from '../physics/newton';
import { G, M_EARTH } from '../../../data/constants';
import { fmt, q } from '../../../utils/format';
import { V3, clamp } from '../../../engine/math/vec';

const F0 = gravitationalForce(M_EARTH, 0.0123 * M_EARTH, 3.844e8);
export function solve(p: Params) {
  const m1 = p.m1 * M_EARTH, m2 = p.m2 * M_EARTH, r = p.r * 1e6, g = G * p.g;
  const density = (m: number) => (m > 20 ? 1330 : m < 0.1 ? 3340 : 5510);
  const R1 = sphereRadius(m1, density(p.m1)), R2 = sphereRadius(m2, density(p.m2));
  const F = gravitationalForce(m1, m2, r, g);
  return { m1, m2, r, g, F, a1: F / m1, a2: F / m2, R1, R2, overlap: r < R1 + R2 };
}
const layout = (p: Params) => {
  const d = clamp(7.5 * Math.sqrt(p.r / 384.4), 1.4, 19);
  const size = (m: number) => clamp(0.85 * Math.pow(m, 0.22), 0.22, 2.1);
  return { d, A: [-d / 2, 0, 0] as V3, B: [d / 2, 0, 0] as V3, sa: size(p.m1), sb: size(p.m2) };
};
export const explorer = defineExperiment<{ t: number }>({
  id: 'gravity-explorer', lab: 'gravity', name: 'Gravity Explorer', blurb: 'Change two masses and their separation, and read Newton’s force law live.',
  params: [
    { key: 'm1', label: 'Mass of body A', type: 'range', unit: 'Earth masses', min: 0.001, max: 1000, log: true, step: 0.001 },
    { key: 'm2', label: 'Mass of body B', type: 'range', unit: 'Earth masses', min: 0.001, max: 1000, log: true, step: 0.0001 },
    { key: 'r', label: 'Centre-to-centre distance', type: 'range', unit: '×1000 km', min: 15, max: 2000, step: 0.1, hint: 'You can also drag body B in the scene.' },
    { key: 'g', label: 'Gravity multiplier', type: 'range', unit: '× G', min: 0, max: 5, step: 0.05 },
    { key: 'grid', label: 'Reference grid', type: 'toggle' }, { key: 'vectors', label: 'Force vectors', type: 'toggle' },
  ],
  defaults: { m1: 1, m2: 0.0123, r: 384.4, g: 1, grid: true, vectors: true },
  view: { target: [0, 0, 0], distance: 13, yaw: 0, pitch: 0.32 },
  scaleNote: 'Visual scale: separation ∝ √r, sizes ∝ m^0.22, arrow length is logarithmic. Calculations use SI units.',
  init: () => ({ t: 0 }),
  measure: (_s, p) => {
    const k = solve(p);
    return [
      { label: 'Gravitational force F', value: q(k.F, 'N', 4), raw: k.F, tone: 'good' },
      { label: 'Compared with real Earth–Moon', value: q(k.F / F0, '×', 4), raw: k.F / F0 },
      { label: 'Direction', value: k.F > 0 ? 'Attractive, along the line of centres' : 'No force (G = 0)' },
      { label: 'Mass A', value: q(k.m1, 'kg') }, { label: 'Mass B', value: q(k.m2, 'kg') },
      { label: 'Distance r', value: q(k.r / 1000, 'km', 4), raw: k.r },
      { label: 'Gravitational constant used', value: q(k.g, 'N·m²/kg²', 5) },
      { label: 'Acceleration of A (F/m₁)', value: q(k.a1, 'm/s²') }, { label: 'Acceleration of B (F/m₂)', value: q(k.a2, 'm/s²') },
      ...(k.overlap ? [{ label: 'Warning', value: 'Bodies would overlap; point-mass formula no longer applies', tone: 'bad' as const }] : []),
    ];
  },
  draw: (_s, p, g, c) => {
    const k = solve(p), v = layout(p);
    g.sun([-0.4, 0.5, 0.8], [2.1, 2, 1.85]); g.sun([0.8, -0.2, -0.5], [0.25, 0.35, 0.9]);
    if (p.grid) g.grid(14, 1, -2.7, [0.22, 0.35, 0.75], 0.2);
    g.sphere(v.A, v.sa, { color: [0.03, 0.14, 0.36], color2: [0.16, 0.3, 0.1], surface: SURF.earth, seed: 1 }, { id: 'A', rot: [0.2, c.time * 0.07, 0.1] });
    g.atmosphere(v.A, v.sa, [0.3, 0.55, 1], 0.9);
    g.sphere(v.B, v.sb, { color: [0.3, 0.29, 0.29], color2: [0.7, 0.68, 0.65], surface: SURF.moon, seed: 4 }, { id: 'B', drag: true, rot: [0, c.time * 0.04, 0] });
    g.label([v.A[0], v.sa + 0.35, 0], `A · ${fmt(p.m1)} M⊕`, 'name'); g.label([v.B[0], v.sb + 0.35, 0], `B · ${fmt(p.m2)} M⊕`, 'name');
    if (p.vectors && k.F > 0) {
      const L = clamp(1.2 + 0.45 * Math.log10(k.F / F0), 0.2, 4.5);
      // Equal and opposite (Newton's third law), drawn from each surface toward the partner.
      g.arrow([v.A[0], -0.001, v.sa + 0.55], [v.A[0] + L, -0.001, v.sa + 0.55], [0.35, 0.9, 1], 0.045, 'F on A');
      g.arrow([v.B[0], 0.001, v.sb + 0.55], [v.B[0] - L, 0.001, v.sb + 0.55], [1, 0.65, 0.3], 0.045, 'F on B');
    }
    const y = -Math.max(v.sa, v.sb) - 0.45;
    g.measureLine([v.A[0], y, 0], [v.B[0], y, 0], `r = ${fmt(p.r * 1000, 4)} km`);
    g.dashed(v.A, [v.A[0], y, 0], [0.4, 0.6, 0.9], 0.14, 1, 0.5); g.dashed(v.B, [v.B[0], y, 0], [0.4, 0.6, 0.9], 0.14, 1, 0.5);
  },
  inspect: (id, _s, p) => {
    const k = solve(p), a = id === 'A';
    return { title: `Body ${id}`, subtitle: 'Idealised uniform sphere', rows: [
      { label: 'Mass', value: q(a ? k.m1 : k.m2, 'kg', 4) }, { label: 'Assumed radius', value: q((a ? k.R1 : k.R2) / 1000, 'km') },
      { label: 'Force on this body', value: q(k.F, 'N', 4) }, { label: 'Resulting acceleration', value: q(a ? k.a1 : k.a2, 'm/s²') },
      { label: 'Its pull at the partner (G·m/r²)', value: q((k.g * (a ? k.m1 : k.m2)) / k.r ** 2, 'm/s²') },
    ], note: 'Both bodies feel the same force. The lighter one accelerates more.' };
  },
  drag: { plane: 'xy', move: (_id, pt, _s, p, set) => { const d = clamp(pt[0] * 2, 1.4, 19); set({ r: Math.round(clamp(384.4 * (d / 7.5) ** 2, 15, 2000) * 10) / 10 }); void p; } },
  chart: (_s, p) => {
    const k = solve(p), pts: [number, number][] = [];
    for (let i = 0; i <= 80; i++) { const r = Math.max(15, p.r * 0.4) + (i / 80) * (p.r * 2.1 - Math.max(15, p.r * 0.4)); pts.push([r, gravitationalForce(k.m1, k.m2, r * 1e6, k.g)]); }
    return { title: 'Force against distance (inverse square)', x: 'r (×1000 km)', y: 'F (N)', series: [{ name: 'F(r)', pts }], marker: [p.r, k.F] };
  },
  equations: [{ title: 'Newton’s law of universal gravitation', tex: 'F = G\\,\\dfrac{m_1 m_2}{r^{2}}', vars: [['F', 'attractive force on each body', 'N'], ['G', 'gravitational constant, 6.6743 × 10⁻¹¹', 'N·m²/kg²'], ['m_1, m_2', 'the two masses', 'kg'], ['r', 'distance between centres', 'm']] },
    { title: 'Resulting accelerations', tex: 'a_1 = \\dfrac{F}{m_1},\\qquad a_2 = \\dfrac{F}{m_2}', vars: [['a', 'instantaneous acceleration', 'm/s²']] }],
  assumptions: ['Bodies are spherically symmetric, so they act like point masses at their centres.', 'Newtonian gravity: no relativistic corrections.', 'This is an instantaneous calculation; the bodies are held in place.', 'The gravity multiplier is a thought experiment. G is a fixed constant in nature.', 'Radii shown in the inspector come from assumed densities.'],
  learn: {
    observe: 'Two bodies pulling on each other with equal and opposite forces whose size depends on both masses and the gap between them.',
    law: 'Newton’s law of universal gravitation, together with his third law for the equal and opposite pair.',
    variables: 'Doubling either mass doubles F. Doubling r divides F by four. Doubling G doubles F. Size, colour and composition do not appear in the formula.',
    why: 'Each mass produces a field that spreads over a sphere of area 4πr², so its strength thins out as 1/r². The second body feels that field in proportion to its own mass.',
    world: 'The Earth–Moon force of about 2 × 10²⁰ N keeps the Moon in orbit and, through its variation across Earth, raises ocean tides.',
  },
  whatIfs: [
    { label: 'What if Earth’s mass doubled?', note: 'Force scales linearly with m₁.', apply: (p) => ({ m1: p.m1 * 2 }) },
    { label: 'What if the Moon moved twice as close?', note: 'Inverse-square law: expect 4× the force.', apply: (p) => ({ r: p.r / 2 }) },
    { label: 'What if gravity were half as strong?', note: 'Force scales linearly with G.', apply: (p) => ({ g: p.g * 0.5 }) },
    { label: 'What if the distance tripled?', note: 'Expect one ninth of the force.', apply: (p) => ({ r: Math.min(2000, p.r * 3) }) },
  ],
  challenge: { title: 'Four times the pull', prompt: 'Using the real Earth and Moon masses and normal gravity, change only the distance until the force is 4× the real Earth–Moon force (within 2 %).',
    check: (_s, p) => {
      const real = Math.abs(p.m1 - 1) < 1e-6 && Math.abs(p.m2 - 0.0123) < 1e-6 && Math.abs(p.g - 1) < 1e-6, ratio = solve(p).F / F0;
      return { pass: real && Math.abs(ratio - 4) <= 0.08, status: real ? `Current force: ${ratio.toFixed(3)}× (target 4.00×)` : 'Restore m₁ = 1, m₂ = 0.0123 and G × 1 first.' };
    } },
});
