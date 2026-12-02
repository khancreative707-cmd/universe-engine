import { defineExperiment, Params } from '../../../engine/simulation/types';
import { buoyantForce } from '../physics/fluids';
import { V3, clamp } from '../../../engine/math/vec';
import { SURF } from '../../../engine/renderer/scene';
import { fmt, q } from '../../../utils/format';
import { chamber, fluidSelect, fluidName, fluidColor, AQUA, AMBER, ROSE, PALE } from './shared';

const G = 9.81;
const MATERIALS: Record<string, { label: string; density: number; color: V3 }> = {
  aluminium: { label: 'Aluminium', density: 2700, color: [0.72, 0.75, 0.8] }, glass: { label: 'Glass', density: 2500, color: [0.55, 0.85, 0.8] },
  iron: { label: 'Iron', density: 7870, color: [0.35, 0.36, 0.4] }, copper: { label: 'Copper', density: 8960, color: [0.8, 0.4, 0.22] },
  lead: { label: 'Lead', density: 11340, color: [0.32, 0.34, 0.45] }, wood: { label: 'Pine wood', density: 500, color: [0.5, 0.27, 0.1] }, ice: { label: 'Ice', density: 917, color: [0.65, 0.85, 1] },
};
/** The sample is a cylinder of 100 cm² cross-section, so each litre adds 10 cm of height. */
export function dunk(p: Params) {
  const V = p.volume / 1000, height = p.volume * 10; // cm
  const lowered = clamp(p.lower / height, 0, 1), floatAt = p.rhoObj / p.rho;
  const fraction = Math.min(lowered, floatAt);
  const weight = p.rhoObj * V * G, displaced = V * fraction, buoyancy = buoyantForce(p.rho, G, displaced);
  const reading = Math.max(0, weight - buoyancy);
  return { V, height, fraction, floating: floatAt <= lowered && floatAt < 1, weight, displaced, buoyancy, reading };
}
const U = 0.11; // scene units per cm
const SURF_Y = 4.2, X = -2.2;
export const archimedesExp = defineExperiment<object>({
  id: 'archimedes', lab: 'fluids', name: 'Archimedes’ Principle', blurb: 'Weigh an object while you lower it, and weigh the liquid it pushes out.',
  params: [
    { key: 'material', label: 'Sample material', type: 'select', options: [...Object.entries(MATERIALS).map(([value, m]) => ({ value, label: m.label })), { value: 'custom', label: 'Custom' }], expand: (v: string) => (MATERIALS[v] ? { rhoObj: MATERIALS[v].density } : {}) },
    { key: 'rhoObj', label: 'Sample density', type: 'range', unit: 'kg/m³', min: 100, max: 12000, step: 1, log: true },
    { key: 'volume', label: 'Sample volume', type: 'range', unit: 'L', min: 0.5, max: 2.5, step: 0.05 },
    fluidSelect(['water', 'seawater', 'ethanol', 'oil', 'glycerin', 'mercury']),
    { key: 'rho', label: 'Liquid density', type: 'range', unit: 'kg/m³', min: 100, max: 14000, step: 1, log: true },
    { key: 'lower', label: 'Lower into liquid', type: 'range', unit: 'cm', min: 0, max: 30, step: 0.1, hint: 'Depth of the sample’s base below the surface. Drag the sample.' },
  ],
  defaults: { material: 'aluminium', rhoObj: 2700, volume: 1.5, fluid: 'water', rho: 998, lower: 0 },
  view: { target: [0.6, 4.4, 0], distance: 15, yaw: 0.14, pitch: 0.17 },
  scaleNote: 'Sample height is drawn to scale at 1.1 units per 10 cm. Arrows share one force scale.',
  init: () => ({}),
  measure: (_s, p) => {
    const k = dunk(p);
    return [
      { label: 'Spring-scale reading', value: q(k.reading, 'N', 4), raw: k.reading, tone: 'good' },
      { label: 'True weight', value: q(k.weight, 'N', 4), raw: k.weight },
      { label: 'Apparent / true weight', value: q((k.reading / k.weight) * 100, '%', 4), raw: k.reading / k.weight },
      { label: 'Buoyant force', value: q(k.buoyancy, 'N', 4), raw: k.buoyancy },
      { label: 'Weight of displaced liquid', value: q(p.rho * k.displaced * G, 'N', 4), raw: p.rho * k.displaced * G },
      { label: 'Volume in the beaker', value: q(k.displaced * 1000, 'L', 4), raw: k.displaced },
      { label: 'Submerged', value: q(k.fraction * 100, '%', 4), raw: k.fraction },
      { label: 'State', value: k.floating ? 'Floating: string slack' : k.fraction >= 1 ? 'Fully submerged' : k.fraction > 0 ? 'Partly submerged' : 'In air', tone: k.floating ? 'warn' : undefined },
    ];
  },
  draw: (_s, p, g) => {
    const k = dunk(p), col = fluidColor(p.rho), steel = { color: [0.32, 0.36, 0.46] as V3, metal: 0.9, rough: 0.3, surface: SURF.brushed };
    chamber(g, -0.25);
    g.box([X, SURF_Y / 2, 0], [4.2, SURF_Y, 3], { color: col, surface: SURF.glass, opacity: 0.15, emissive: 0.05 });
    for (const z of [-1.5, 1.5]) { g.line([X - 2.1, SURF_Y, z], [X + 2.1, SURF_Y, z], PALE, 2, 0.85, true); g.line([X - 2.1, 0, z], [X + 2.1, 0, z], PALE, 1.4, 0.5); for (const x of [X - 2.1, X + 2.1]) g.line([x, 0, z], [x, SURF_Y + 0.15, z], PALE, 1.4, 0.55); }
    // Spout and beaker
    g.cylinder([X + 2.1, SURF_Y, 0], [X + 3.3, SURF_Y - 0.45, 0], 0.09, steel);
    const bx = 2.6, bh = 2.8, fill = (k.displaced / 0.0025) * (bh - 0.25);
    g.cylinder([bx, 0.45, 0], [bx, 0.45 + Math.max(0.001, fill), 0], 0.95, { color: col, surface: SURF.glass, opacity: 0.32, emissive: 0.12 });
    for (const y of [0.45, 0.45 + bh]) g.circle([bx, y, 0], 1, PALE, 1.5, 0.75);
    for (const a of [0, 1.57, 3.14, 4.71]) g.line([bx + Math.cos(a), 0.45, Math.sin(a)], [bx + Math.cos(a), 0.45 + bh, Math.sin(a)], PALE, 1.2, 0.45);
    g.box([bx, 0.2, 0], [2.8, 0.4, 2.4], steel); g.label([bx, 0.45 + bh + 0.5, 0], `displaced ${fmt(k.displaced * 1000)} L = ${fmt(k.buoyancy)} N`, 'measure');
    if (k.displaced > 0 && fill < bh - 0.2) g.line([X + 3.3, SURF_Y - 0.45, 0], [bx - 0.5, 0.5 + fill, 0], col, 1.5, 0.5, true);
    // Sample on a spring scale
    const hu = k.height * U, depthDrawn = Math.min(p.lower, k.floating ? k.fraction * k.height : p.lower), base = SURF_Y - depthDrawn * U, centre: V3 = [X, base + hu / 2, 0];
    const mat = MATERIALS[p.material] && MATERIALS[p.material].density === p.rhoObj ? MATERIALS[p.material].color : ([0.7, 0.4, 0.75] as V3);
    g.cylinder([X, base, 0], [X, base + hu, 0], 0.62, { color: mat, metal: p.rhoObj > 2000 ? 0.85 : 0.15, rough: 0.3 }, { id: 'sample', drag: true, pick: Math.max(0.8, hu / 2) });
    const top = 9.1; g.box([X, top + 0.55, 0], [2.2, 0.9, 0.5], steel); g.cylinder([X - 3, top + 1.15, 0], [X + 3, top + 1.15, 0], 0.09, steel);
    g.label([X, top + 0.55, 0.4], `${fmt(k.reading, 4)} N`, 'name');
    // Spring stretches with tension.
    const springTop = top + 0.1, springLen = 0.5 + 1.1 * (k.reading / k.weight), coil: V3[] = [];
    for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 9; coil.push([X + Math.cos(a) * 0.22, springTop - t * springLen, Math.sin(a) * 0.22]); }
    g.polyline(coil, [0.85, 0.88, 0.95], 1.8, 0.95);
    if (!k.floating) g.line([X, springTop - springLen, 0], [X, base + hu, 0], PALE, 1.6, 0.9);
    else { const a: V3 = [X, springTop - springLen, 0], b: V3 = [X, base + hu, 0]; g.polyline([a, [X + 0.35, (a[1] + b[1]) / 2, 0], b], PALE, 1.4, 0.7); }
    // Free-body arrows
    const sc = 2.4 / k.weight, ax = X - 1.15;
    g.arrow([ax, centre[1], 0.9], [ax, centre[1] - k.weight * sc, 0.9], ROSE, 0.045, 'W');
    if (k.buoyancy > 0) g.arrow([ax - 0.4, centre[1], 0.9], [ax - 0.4, centre[1] + k.buoyancy * sc, 0.9], AQUA, 0.045, 'Fb');
    if (k.reading > 0.01) g.arrow([ax - 0.8, centre[1], 0.9], [ax - 0.8, centre[1] + k.reading * sc, 0.9], AMBER, 0.045, 'T');
    g.label([X, 0.4, 1.7], fluidName(p.fluid, p.rho), 'dim');
  },
  drag: { plane: 'xy', move: (_id, pt, _s, p, set) => set({ lower: +clamp((SURF_Y - (pt[1] - (p.volume * 10 * U) / 2)) / U, 0, 30).toFixed(1) }) },
  inspect: (_id, _s, p) => { const k = dunk(p); return { title: 'Sample', rows: [{ label: 'Mass', value: q(p.rhoObj * k.V, 'kg', 4) }, { label: 'Volume', value: q(p.volume, 'L') }, { label: 'Height', value: q(k.height, 'cm') }, { label: 'Density', value: q(p.rhoObj, 'kg/m³', 4) }] }; },
  chart: (_s, p) => { const a: [number, number][] = [], b: [number, number][] = []; for (let d = 0; d <= 30.01; d += 0.25) { const k = dunk({ ...p, lower: d }); a.push([d, k.reading]); b.push([d, k.buoyancy]); } return { title: 'Forces while lowering', x: 'base depth (cm)', y: 'force (N)', series: [{ name: 'scale reading', pts: a }, { name: 'buoyant force', pts: b }], marker: [p.lower, dunk(p).reading] }; },
  equations: [
    { title: 'Archimedes’ principle', tex: 'F_b=\\rho_f\\,g\\,V_{\\text{sub}}', vars: [['F_b', 'buoyant force', 'N'], ['\\rho_f', 'liquid density', 'kg/m³'], ['V_{\\text{sub}}', 'submerged volume', 'm³']] },
    { title: 'Scale reading (apparent weight)', tex: 'T=\\max(0,\;\\rho_o V g-F_b)', vars: [['T', 'string tension', 'N'], ['\\rho_o', 'sample density', 'kg/m³'], ['V', 'sample volume', 'm³']] },
  ],
  assumptions: ['Quasi-static lowering: the sample is at rest at every setting.', 'The tank starts brim-full, and all displaced liquid reaches the beaker.', 'Buoyancy from air is neglected; g = 9.81 m/s².'],
  learn: {
    observe: 'As the sample goes under, the scale reading falls by exactly the weight of the liquid collected in the beaker.', law: 'Archimedes’ principle.',
    variables: 'Submerged volume and liquid density set the buoyant force. The sample’s own density only sets its true weight.', why: 'The liquid that used to fill that space was held up by this same force, so anything occupying the space receives it too.',
    world: 'Jewellers test metals by weighing them in water, and hydrometers read density from how deep they float.',
  },
  whatIfs: [
    { label: 'What if you lowered it completely?', note: 'The reading stops changing once it is under.', apply: () => ({ lower: 30 }) },
    { label: 'What if the sample were lead?', note: 'Same buoyant force, much more weight.', apply: () => ({ material: 'lead', rhoObj: 11340 }) },
    { label: 'What if the sample were wood?', note: 'It floats and the string goes slack.', apply: () => ({ material: 'wood', rhoObj: 500, lower: 20 }) },
    { label: 'What if the liquid were mercury?', note: 'Aluminium floats on it.', apply: () => ({ fluid: 'mercury', rho: 13534 }) },
  ],
  challenge: { title: 'Sixty percent', prompt: 'With the sample fully submerged, make the scale read 60 % of the true weight (±0.5 %).',
    check: (_s, p) => { const k = dunk(p), r = k.reading / k.weight; return { pass: k.fraction >= 0.999 && Math.abs(r - 0.6) <= 0.005, status: k.fraction < 0.999 ? 'Submerge the sample fully.' : `Reading is ${(r * 100).toFixed(1)} % of the weight` }; } },
});
