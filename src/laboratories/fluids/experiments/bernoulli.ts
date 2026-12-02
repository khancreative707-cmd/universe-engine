import { defineExperiment, Params } from '../../../engine/simulation/types';
import { venturi, totalPressure, WATER_VAPOUR_20C } from '../physics/fluids';
import { V3, clamp } from '../../../engine/math/vec';
import { rng } from '../../../engine/math/rng';
import { fmt, q } from '../../../utils/format';
import { chamber, fluidSelect, fluidName, AQUA, AMBER, PALE, ROSE } from './shared';
import type { Geometry } from '../../../engine/renderer/geometry';
import { Scene, SURF } from '../../../engine/renderer/scene';

const G = 9.81, R = 1.25, BASE = 2.6;
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
/** 0 in the wide sections, 1 in the throat. */
const necking = (x: number) => smooth((x + 3.6) / 2.4) * (1 - smooth((x - 1.2) / 3));
const ratioAt = (p: Params, x: number) => 1 + (p.ratio - 1) * necking(x);
const riseAt = (p: Params, x: number) => p.rise * necking(x);
const centreY = (p: Params, x: number) => BASE + riseAt(p, x) * 0.9;
export function stationFlow(p: Params, x: number) { return venturi(p.rho, G, p.v1, ratioAt(p, x), p.p1 * 1000, riseAt(p, x)); }
function pipe(p: Params): Geometry {
  const nx = 90, na = 28, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nx; i++) {
    const x = -8 + (16 * i) / nx, r = R * ratioAt(p, x), y = centreY(p, x);
    for (let j = 0; j <= na; j++) { const a = (j / na) * Math.PI * 2; pos.push(x, y + Math.cos(a) * r, Math.sin(a) * r); nor.push(0, Math.cos(a), Math.sin(a)); }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return { positions: new Float32Array(pos), normals: new Float32Array(nor), indices: new Uint32Array(idx) };
}
interface State { parts: { x: number; r: number; a: number }[] }
const STATIONS = [{ x: -5.6, name: 'Inlet' }, { x: 0, name: 'Throat' }, { x: 6, name: 'Outlet' }];
export const bernoulliExp = defineExperiment<State>({
  id: 'bernoulli', lab: 'fluids', name: 'Bernoulli & Venturi', blurb: 'Squeeze a pipe, speed up the flow and read the pressure drop.',
  params: [
    fluidSelect(['water', 'seawater', 'ethanol', 'air']),
    { key: 'rho', label: 'Density', type: 'range', unit: 'kg/m³', min: 1, max: 1500, step: 0.1, log: true },
    { key: 'v1', label: 'Inlet speed', type: 'range', unit: 'm/s', min: 0, max: 12, step: 0.01 },
    { key: 'ratio', label: 'Throat / inlet diameter', type: 'range', unit: '', min: 0.25, max: 1, step: 0.01 },
    { key: 'D', label: 'Inlet diameter', type: 'range', unit: 'cm', min: 1, max: 30, step: 0.5 },
    { key: 'rise', label: 'Throat height change', type: 'range', unit: 'm', min: -1, max: 2, step: 0.05 },
    { key: 'p1', label: 'Inlet absolute pressure', type: 'range', unit: 'kPa', min: 50, max: 500, step: 1 },
  ],
  defaults: { fluid: 'water', rho: 998, v1: 1.5, ratio: 0.6, D: 10, rise: 0, p1: 200 },
  view: { target: [0, 3.5, 0], distance: 17.5, yaw: 0.16, pitch: 0.16 },
  clock: { dt: 0.005, rate: 1, unit: 's' },
  scaleNote: 'Particle speed shows the speed ratio between sections, not real m/s. Column heights show pressure relative to the inlet.',
  init: () => { const r = rng(11); return { parts: Array.from({ length: 220 }, () => ({ x: -8 + r() * 16, r: Math.sqrt(r()) * 0.86, a: r() * Math.PI * 2 })) }; },
  step: (s, p, dt) => {
    const base = p.v1 > 0 ? 0.55 + Math.log10(1 + p.v1) * 1.4 : 0;
    for (const k of s.parts) { const rr = ratioAt(p, k.x); k.x += (base / (rr * rr)) * dt; if (k.x > 8) k.x -= 16; }
  },
  measure: (_s, p) => {
    const t = stationFlow(p, 0), D = p.D / 100, Q = (p.v1 * Math.PI * D * D) / 4, bad = t.pressure < WATER_VAPOUR_20C;
    return [
      { label: 'Throat speed', value: q(t.speed, 'm/s', 4), raw: t.speed, tone: 'good' },
      { label: 'Pressure drop to the throat', value: bad ? 'Model invalid' : q(t.drop / 1000, 'kPa', 4), raw: t.drop, tone: bad ? 'bad' : 'good' },
      { label: 'Throat absolute pressure', value: bad ? `Predicts ${fmt(t.pressure / 1000)} kPa` : q(t.pressure / 1000, 'kPa', 4), raw: t.pressure, tone: bad ? 'bad' : undefined },
      { label: 'Volume flow rate', value: q(Q * 1000, 'L/s', 4), raw: Q },
      { label: 'Mass flow rate', value: q(Q * p.rho, 'kg/s', 4) },
      { label: 'P + ½ρv² + ρgz at inlet', value: q(totalPressure(p.rho, G, p.p1 * 1000, p.v1, 0) / 1000, 'kPa', 5) },
      { label: 'P + ½ρv² + ρgz at throat', value: q(totalPressure(p.rho, G, t.pressure, t.speed, p.rise) / 1000, 'kPa', 5) },
      ...(bad ? [{ label: 'Warning', value: p.fluid === 'air' ? 'Pressure this low is outside the incompressible model.' : 'Below vapour pressure: a real liquid would cavitate.', tone: 'bad' as const }] : []),
      ...(p.fluid === 'air' && t.speed > 100 ? [{ label: 'Warning', value: 'Above about 100 m/s air compressibility matters.', tone: 'warn' as const }] : []),
    ];
  },
  draw: (s, p, g: Scene) => {
    chamber(g, -0.2);
    g.custom('venturi', pipe(p), { color: [0.2, 0.5, 0.85], surface: SURF.glass, opacity: 0.1, emissive: 0.03 });
    for (const x of [-8, -5.6, 6, 8]) g.torus([x, centreY(p, x), 0], R * ratioAt(p, x) + 0.04, { color: [0.4, 0.45, 0.56], metal: 0.9, rough: 0.3 }, [0, 0, Math.PI / 2], true);
    for (const x of [-7, 7]) g.cylinder([x, 0, 0], [x, BASE - R, 0], 0.2, { color: [0.25, 0.3, 0.42], metal: 0.85, rough: 0.35 });
    for (const sign of [1, -1]) { const pts: V3[] = []; for (let x = -8; x <= 8.01; x += 0.2) pts.push([x, centreY(p, x) + sign * R * ratioAt(p, x), 0]); g.polyline(pts, PALE, 1.5, 0.75, true); }
    for (const k of s.parts) {
      const rr = ratioAt(p, k.x), r = R * rr * k.r, speed = 1 / (rr * rr), hot = clamp((speed - 1) / 5, 0, 1);
      const col: V3 = [0.2 + 0.8 * hot, 0.75, 1 - 0.65 * hot], pos: V3 = [k.x, centreY(p, k.x) + Math.cos(k.a) * r, Math.sin(k.a) * r];
      g.sprite(pos, col, 0.09, 0.95); g.line([pos[0] - Math.min(0.9, 0.09 * speed * Math.min(3, p.v1)), pos[1], pos[2]], pos, col, 1.4, 0.45, true);
    }
    // Manometers: one column per station, scaled around the inlet pressure.
    const span = Math.max(1, ...STATIONS.map((st) => Math.abs(stationFlow(p, st.x).drop)), 20000);
    for (const st of STATIONS) {
      const f = stationFlow(p, st.x), y0 = centreY(p, st.x) + R * ratioAt(p, st.x), top = 7.9;
      const level = clamp(6.3 - (f.drop / span) * 1.7, y0 + 0.08, top - 0.1), bad = f.pressure < WATER_VAPOUR_20C;
      g.cylinder([st.x, y0, 0], [st.x, level, 0], 0.17, { color: bad ? ROSE : AQUA, emissive: 0.55, metal: 0.2, rough: 0.3 }, { id: 'm-' + st.name, pick: 0.5 });
      g.cylinder([st.x, y0, 0], [st.x, top, 0], 0.24, { color: [0.5, 0.7, 1], surface: SURF.glass, opacity: 0.08 });
      g.label([st.x, top + 0.45, 0], `${st.name}: ${bad ? 'invalid' : fmt(f.pressure / 1000, 4) + ' kPa'}`, 'name');
      g.arrow([st.x - 0.7, centreY(p, st.x), R + 0.25], [st.x - 0.7 + clamp(f.speed * 0.22, 0.001, 3.2), centreY(p, st.x), R + 0.25], AMBER, 0.045);
      g.label([st.x, centreY(p, st.x) - R - 0.5, R], `${fmt(f.speed)} m/s`, 'measure');
    }
    g.dashed([-7.5, 6.3, 0], [7.5, 6.3, 0], PALE, 0.2, 1, 0.35);
    g.label([-7.9, 0.5, 1.8], `${fluidName(p.fluid, p.rho)} →`, 'dim');
  },
  inspect: (id, _s, p) => { const st = STATIONS.find((x) => 'm-' + x.name === id); if (!st) return null; const f = stationFlow(p, st.x); return { title: `${st.name} station`, rows: [{ label: 'Diameter', value: q(p.D * ratioAt(p, st.x), 'cm') }, { label: 'Speed', value: q(f.speed, 'm/s') }, { label: 'Absolute pressure', value: q(f.pressure / 1000, 'kPa', 4) }, { label: 'Height', value: q(riseAt(p, st.x), 'm') }] }; },
  chart: (_s, p) => { const pts: [number, number][] = []; for (let x = -8; x <= 8.01; x += 0.2) pts.push([x, stationFlow(p, x).pressure / 1000]); return { title: 'Pressure along the pipe', x: 'position (scene units)', y: 'P (kPa)', series: [{ name: 'static pressure', pts }], marker: [0, stationFlow(p, 0).pressure / 1000] }; },
  equations: [
    { title: 'Continuity', tex: 'A_1v_1=A_2v_2\;\\Rightarrow\;v_2=v_1\\left(\\dfrac{D_1}{D_2}\\right)^{2}', vars: [['A', 'cross-sectional area', 'm²'], ['v', 'mean flow speed', 'm/s'], ['D', 'diameter', 'm']] },
    { title: 'Bernoulli’s equation', tex: 'P+\\tfrac12\\rho v^2+\\rho g z=\\text{constant}', vars: [['P', 'static pressure', 'Pa'], ['\\rho', 'density', 'kg/m³'], ['z', 'height', 'm'], ['g', '9.81', 'm/s²']] },
  ],
  assumptions: ['Steady, incompressible flow with no viscosity and no energy losses, along a streamline.', 'Speed is uniform across each cross-section.', 'This is an analytic one-dimensional model drawn with tracer particles. It is not computational fluid dynamics.', 'Cavitation is flagged using the vapour pressure of water at 20 °C and is not simulated.'],
  learn: {
    observe: 'Particles rush through the narrow throat while the pressure column there drops.', law: 'Conservation of mass (continuity) and of energy (Bernoulli).',
    variables: 'The diameter ratio sets the speed-up as its inverse square. The pressure drop grows with speed squared.', why: 'To speed up, fluid must be pushed from behind harder than it is resisted in front, so pressure falls along the way into the throat.',
    world: 'Venturi flow meters, carburettors and spray nozzles use this pressure drop.',
  },
  whatIfs: [
    { label: 'What if the throat were 30 % narrower?', note: 'Speed rises steeply as the gap closes.', apply: (p) => ({ ratio: clamp(+(p.ratio * 0.7).toFixed(2), 0.25, 1) }) },
    { label: 'What if the inlet speed doubled?', note: 'Four times the pressure drop.', apply: (p) => ({ v1: Math.min(12, p.v1 * 2) }) },
    { label: 'What if the throat were raised 2 m?', note: 'Lifting the fluid costs extra pressure.', apply: () => ({ rise: 2 }) },
    { label: 'What if air flowed instead?', note: 'Far smaller pressure changes.', apply: () => ({ fluid: 'air', rho: 1.2 }) },
  ],
  challenge: { title: 'Meter a 20 kPa drop', prompt: 'With fresh water and a level pipe, create a pressure drop of 20.0 kPa (±1 %) between inlet and throat.',
    check: (_s, p) => { const t = stationFlow(p, 0), ok = p.fluid === 'water' && Math.abs(p.rho - 998) < 0.5 && Math.abs(p.rise) < 1e-9; return { pass: ok && Math.abs(t.drop - 20000) <= 200 && t.pressure > WATER_VAPOUR_20C, status: ok ? `Drop = ${(t.drop / 1000).toFixed(2)} kPa` : 'Use fresh water with no height change.' }; } },
});
