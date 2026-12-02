import { defineExperiment, Params } from '../../../engine/simulation/types';
import { gaugePressure, absolutePressure, effluxSpeed, P_ATM } from '../physics/fluids';
import { V3, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';
import { chamber, tank, fluidSelect, fluidName, fluidColor, AMBER, PALE } from './shared';

const W = 7, D = 3.2, TOP = 12.4, FRONT = D / 2 + 0.15;
const depthOf = (p: Params) => clamp(p.depth, 0, p.level);
const HOLES = [0.25, 0.5, 0.75];
export const pressureExp = defineExperiment<object>({
  id: 'pressure', lab: 'fluids', name: 'Pressure & Depth', blurb: 'Lower a probe through a deep tank and watch pressure build with the weight above it.',
  params: [
    fluidSelect(['water', 'seawater', 'ethanol', 'oil', 'glycerin', 'mercury']),
    { key: 'rho', label: 'Density', type: 'range', unit: 'kg/m³', min: 100, max: 14000, step: 1, log: true },
    { key: 'depth', label: 'Probe depth', type: 'range', unit: 'm', min: 0, max: 12, step: 0.01, hint: 'Drag the probe up and down.' },
    { key: 'level', label: 'Liquid level', type: 'range', unit: 'm', min: 1, max: 12, step: 0.1 },
    { key: 'g', label: 'Gravitational acceleration', type: 'range', unit: 'm/s²', min: 0, max: 25, step: 0.01 },
    { key: 'jets', label: 'Open side holes', type: 'toggle' },
  ],
  defaults: { fluid: 'water', rho: 998, depth: 3, level: 11, g: 9.81, jets: true },
  view: { target: [3.2, 5.8, 0], distance: 24.5, yaw: 0.2, pitch: 0.13 },
  scaleNote: '1 scene unit = 1 m. Arrow length is proportional to absolute pressure.',
  init: () => ({}),
  measure: (_s, p) => {
    const h = depthOf(p), pg = gaugePressure(p.rho, p.g, h), pa = absolutePressure(p.rho, p.g, h);
    return [
      { label: 'Probe depth h', value: q(h, 'm'), raw: h, tone: p.depth > p.level ? 'warn' : undefined },
      { label: 'Gauge pressure ρgh', value: q(pg / 1000, 'kPa', 4), raw: pg, tone: 'good' },
      { label: 'Absolute pressure', value: q(pa / 1000, 'kPa', 4), raw: pa },
      { label: 'In atmospheres', value: q(pa / P_ATM, 'atm', 4), raw: pa / P_ATM },
      { label: 'Net force on a 1 m² wall (air outside)', value: q(pg / 1000, 'kN', 4), raw: pg },
      { label: 'Pressure at the bottom (gauge)', value: q(gaugePressure(p.rho, p.g, p.level) / 1000, 'kPa', 4) },
      { label: 'Jet speed from a hole at this depth', value: q(effluxSpeed(p.g, h), 'm/s'), raw: effluxSpeed(p.g, h) },
      { label: 'Fluid', value: fluidName(p.fluid, p.rho) },
    ];
  },
  draw: (_s, p, g, ctx) => {
    chamber(g, -0.25);
    const col = fluidColor(p.rho), h = depthOf(p), y = p.level - h;
    tank(g, W, TOP, D, p.level, col, 0.15);
    // Depth marks
    for (let m = 0; m <= p.level + 1e-6; m += 2) { const yy = p.level - m; g.line([-W / 2 - 0.35, yy, D / 2], [-W / 2, yy, D / 2], PALE, 1.5, 0.8); g.label([-W / 2 - 0.9, yy, D / 2], `${m} m`, 'dim'); }
    // Probe: pressure acts equally from every direction.
    const at: V3 = [0, y, FRONT], pa = absolutePressure(p.rho, p.g, h), len = clamp(0.35 + (pa / P_ATM) * 0.45, 0.4, 2.6);
    g.cylinder([0, TOP + 0.5, FRONT], [0, y + 0.25, FRONT], 0.045, { color: [0.6, 0.65, 0.75], metal: 0.9, rough: 0.3 });
    g.sphere(at, 0.32, { color: [1, 0.6, 0.18], metal: 0.75, rough: 0.2, emissive: 0.15 }, { id: 'probe', drag: true, pick: 0.7 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, d: V3 = [Math.cos(a), Math.sin(a), 0]; g.arrow([d[0] * (0.38 + len), y + d[1] * (0.38 + len), FRONT], [d[0] * 0.38, y + d[1] * 0.38, FRONT], AMBER, 0.032); }
    g.label([0, y - 0.42 - len - 0.25, FRONT], `${fmt(pa / 1000, 4)} kPa absolute`, 'measure');
    if (h > 0.05) g.measureLine([-W / 2 + 0.55, p.level, FRONT], [-W / 2 + 0.55, y, FRONT], `h = ${fmt(h)} m`);
    g.dashed([-W / 2 + 0.55, y, FRONT], [-0.4, y, FRONT], PALE, 0.18, 1, 0.45);
    // Torricelli jets
    if (p.jets && p.g > 0) for (const f of HOLES) {
      const hy = p.level * f, head = p.level - hy, v = effluxSpeed(p.g, head), T = Math.sqrt((2 * hy) / p.g);
      const pts: V3[] = []; for (let i = 0; i <= 36; i++) { const t = (T * i) / 36; pts.push([W / 2 + v * t, hy - 0.5 * p.g * t * t, 0]); }
      g.sphere([W / 2, hy, 0], 0.12, { color: [0.8, 0.85, 0.95], metal: 0.9, rough: 0.2 });
      g.polyline(pts, col, 5, 0.35, true); g.polyline(pts, PALE, 1.6, 0.8, true);
      for (let k = 0; k < 9; k++) { const t = ((ctx.time * 0.55 + k / 9) % 1) * T; g.sprite([W / 2 + v * t, hy - 0.5 * p.g * t * t, 0], PALE, 0.13, 0.85); }
      g.label([W / 2 + 1.1, hy + 0.35, 0], `${fmt(v)} m/s`, 'dim');
    }
    g.label([0, TOP + 0.9, -D / 2], `${fluidName(p.fluid, p.rho)} · ρ = ${fmt(p.rho, 4)} kg/m³`, 'name');
  },
  drag: { plane: 'xy', move: (_id, pt, _s, p, set) => set({ depth: +clamp(p.level - pt[1], 0, p.level).toFixed(2) }) },
  inspect: (_id, _s, p) => { const h = depthOf(p); return { title: 'Pressure probe', rows: [{ label: 'Depth', value: q(h, 'm') }, { label: 'Gauge', value: q(gaugePressure(p.rho, p.g, h) / 1000, 'kPa', 4) }, { label: 'Absolute', value: q(absolutePressure(p.rho, p.g, h) / 1000, 'kPa', 4) }], note: 'Pressure at a point pushes equally in all directions.' }; },
  chart: (_s, p) => { const pts: [number, number][] = [[0, P_ATM / 1000], [p.level, absolutePressure(p.rho, p.g, p.level) / 1000]]; return { title: 'Absolute pressure against depth', x: 'depth (m)', y: 'P (kPa)', series: [{ name: 'P(h)', pts }], marker: [depthOf(p), absolutePressure(p.rho, p.g, depthOf(p)) / 1000] }; },
  equations: [
    { title: 'Hydrostatic pressure', tex: 'P=P_0+\\rho g h', vars: [['P', 'absolute pressure at depth', 'Pa'], ['P_0', 'surface pressure, 101 325', 'Pa'], ['\\rho', 'fluid density', 'kg/m³'], ['g', 'gravitational acceleration', 'm/s²'], ['h', 'depth below the surface', 'm']] },
    { title: 'Torricelli’s law (side jets)', tex: 'v=\\sqrt{2gh}', vars: [['v', 'ideal exit speed', 'm/s']] },
    { title: 'Force on a flat area', tex: 'F=PA', vars: [['F', 'force, perpendicular to the surface', 'N'], ['A', 'area', 'm²']] },
  ],
  assumptions: ['Static, incompressible liquid of uniform density.', 'Jets are ideal: no viscosity or air drag, and the tank is refilled so the level stays constant.', 'The 1 m² figure uses the pressure at one depth; a tall wall feels a range of pressures.'],
  learn: {
    observe: 'Pressure rises steadily as the probe goes deeper, and lower holes shoot water out faster.', law: 'Hydrostatic equilibrium: each layer supports the weight of everything above it.',
    variables: 'Depth, density and gravity. The width or shape of the tank does not appear.', why: 'A column of fluid of height h weighs ρghA, and that weight is spread over its base area A.',
    world: 'About every 10 m of water adds one atmosphere, which is why divers equalise their ears and dams are thicker at the base.',
  },
  whatIfs: [
    { label: 'What if the tank held mercury?', note: 'About 13.6 times more pressure at the same depth.', apply: () => ({ fluid: 'mercury', rho: 13534 }) },
    { label: 'What if this were on the Moon?', note: 'Weaker gravity, gentler jets.', apply: () => ({ g: 1.62 }) },
    { label: 'What if there were no gravity?', note: 'Only the surface pressure remains.', apply: () => ({ g: 0 }) },
    { label: 'What if the probe went twice as deep?', note: 'Gauge pressure doubles.', apply: (p) => ({ depth: Math.min(p.level, p.depth * 2) }) },
  ],
  challenge: { title: 'Two atmospheres', prompt: 'In fresh water on Earth, place the probe where the absolute pressure is 2.00 atm (±0.5 %).',
    check: (_s, p) => { const ok = p.fluid === 'water' && Math.abs(p.rho - 998) < 0.5 && Math.abs(p.g - 9.81) < 0.005, atm = absolutePressure(p.rho, p.g, depthOf(p)) / P_ATM; return { pass: ok && Math.abs(atm - 2) <= 0.01, status: ok ? `Now ${atm.toFixed(3)} atm` : 'Use fresh water and g = 9.81.' }; } },
});
