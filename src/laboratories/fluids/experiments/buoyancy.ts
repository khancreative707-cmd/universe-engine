import { defineExperiment, Params } from '../../../engine/simulation/types';
import { bodyStep, bodyForces, buoyantForce, Body } from '../physics/fluids';
import { V3, clamp } from '../../../engine/math/vec';
import { SURF, Material } from '../../../engine/renderer/scene';
import { fmt, q } from '../../../utils/format';
import { chamber, tank, fluidSelect, fluidName, fluidColor, AQUA, ROSE } from './shared';

export interface Block { id: string; name: string; density: number; size: number }
interface Floater extends Body { id: string; x: number }
interface State { bodies: Floater[]; held: string | null }
const W = 12, D = 3.4, SURFACE = 6, DROP = 7.4;
const blocks = (p: Params) => p.objects as Block[];
const matFor = (density: number): Material =>
  density < 750 ? { color: [0.45, 0.23, 0.09], rough: 0.75, surface: SURF.rock, seed: 3 }
  : density < 960 ? { color: [0.6, 0.82, 0.95], rough: 0.15, metal: 0.2, surface: SURF.ice, color2: [0.9, 0.96, 1] }
  : density < 1900 ? { color: [0.75, 0.3, 0.55], rough: 0.4, metal: 0.15 }
  : { color: [0.55, 0.58, 0.66], rough: 0.28, metal: 0.95, surface: SURF.brushed };
function place(s: State, p: Params) {
  const list = blocks(p), gap = W / (list.length + 1);
  s.bodies = list.map((b, i) => {
    const old = s.bodies.find((x) => x.id === b.id);
    return { id: b.id, x: -W / 2 + gap * (i + 1), y: old ? old.y : DROP, v: old ? old.v : 0 };
  });
}
function status(f: Floater, b: Block, p: Params) {
  const k = bodyForces(f, b.size, b.density, p.rho, p.g, SURFACE), onFloor = f.y - b.size / 2 < 0.01, still = Math.abs(f.v) < 0.05;
  const text = onFloor && k.net <= 0 ? 'Resting on the bottom' : !still ? (f.v > 0 ? 'Rising' : 'Sinking') : k.fraction < 0.999 ? 'Floating' : Math.abs(k.net) / Math.max(k.weight, 1e-9) <= 0.005 ? 'Suspended (neutral)' : k.net < 0 ? 'Sinking slowly' : 'Rising slowly';
  return { ...k, text, onFloor, still };
}
let serial = 10;
const adder = (label: string, name: string, density: number, size: number) => ({ label, make: () => ({ id: 'b' + serial++, name, density, size }) });
export const buoyancyExp = defineExperiment<State>({
  id: 'buoyancy', lab: 'fluids', name: 'Buoyancy Tank', blurb: 'Drop blocks of different densities and see which float, sink or hang in place.',
  params: [
    fluidSelect(['water', 'seawater', 'ethanol', 'oil', 'glycerin', 'mercury']),
    { key: 'rho', label: 'Fluid density', type: 'range', unit: 'kg/m³', min: 100, max: 14000, step: 1, log: true },
    { key: 'g', label: 'Gravitational acceleration', type: 'range', unit: 'm/s²', min: 0, max: 25, step: 0.01 },
    { key: 'objects', label: 'Objects', type: 'list', itemName: 'object', maxItems: 5, minItems: 1,
      fields: [{ key: 'density', label: 'Density', unit: 'kg/m³', min: 50, max: 12000, step: 1 }, { key: 'size', label: 'Edge length', unit: 'm', min: 0.4, max: 1.8, step: 0.05 }],
      adders: [adder('Add wood', 'Pine', 500, 1.1), adder('Add ice', 'Ice', 917, 1.2), adder('Add aluminium', 'Aluminium', 2700, 0.8)] },
    { key: 'forces', label: 'Show force arrows', type: 'toggle' },
  ],
  defaults: { fluid: 'water', rho: 998, g: 9.81, forces: true, objects: [
    { id: 'b1', name: 'Test block', density: 650, size: 1.4 }, { id: 'b2', name: 'Ice', density: 917, size: 1.2 }, { id: 'b3', name: 'Steel', density: 7850, size: 0.8 }] },
  view: { target: [0, 3.8, 0], distance: 16, yaw: 0.14, pitch: 0.14 },
  clock: { dt: 0.002, rate: 1, unit: 's' },
  scaleNote: '1 scene unit = 1 m. The tank is treated as large, so its level does not rise.',
  init: (p) => { const s: State = { bodies: [], held: null }; place(s, p); return s; },
  update: place,
  step: (s, p, dt) => { for (const b of blocks(p)) { const f = s.bodies.find((x) => x.id === b.id); if (f && s.held !== f.id) bodyStep(f, b.size, b.density, p.rho, p.g, SURFACE, 0, dt); } },
  measure: (s, p) => {
    const list = blocks(p), first = list[0], k = status(s.bodies[0], first, p);
    return [
      { label: `${first.name}: state`, value: k.text, tone: k.onFloor ? 'warn' : 'good' },
      { label: 'Submerged fraction', value: q(k.fraction * 100, '%', 4), raw: k.fraction },
      { label: 'Displaced volume', value: q(k.volume * k.fraction, 'm³', 4) },
      { label: 'Weight', value: q(k.weight / 1000, 'kN', 4), raw: k.weight },
      { label: 'Buoyant force ρgV', value: q(k.buoyancy / 1000, 'kN', 4), raw: k.buoyancy },
      { label: 'Net force (without drag or support)', value: q(k.net / 1000, 'kN'), raw: k.net },
      { label: 'Vertical speed', value: q(s.bodies[0].v, 'm/s'), raw: s.bodies[0].v },
      { label: 'Density ratio object / fluid', value: fmt(first.density / p.rho, 4), raw: first.density / p.rho },
      ...list.slice(1).map((b, i) => ({ label: b.name, value: `${status(s.bodies[i + 1], b, p).text} · ${fmt(status(s.bodies[i + 1], b, p).fraction * 100)} % under` })),
    ];
  },
  draw: (s, p, g, ctx) => {
    chamber(g, -0.25); tank(g, W, 8.6, D, SURFACE, fluidColor(p.rho), 0.14);
    blocks(p).forEach((b) => {
      const f = s.bodies.find((x) => x.id === b.id); if (!f) return;
      const k = bodyForces(f, b.size, b.density, p.rho, p.g, SURFACE), pos: V3 = [f.x, f.y, 0];
      g.box(pos, [b.size, b.size, b.size], matFor(b.density), { id: b.id, drag: true, pick: b.size * 0.8 });
      if (ctx.selected === b.id) g.circle([f.x, f.y, b.size / 2 + 0.02], b.size * 0.85, AQUA, 1.5, 0.8, 'xy');
      g.label([f.x, f.y + b.size / 2 + 0.35, b.size / 2], `${b.name} · ${fmt(b.density, 4)} kg/m³`, 'name');
      if (p.forces && p.g > 0) {
        const scale = 2.2 / Math.max(k.weight, buoyantForce(p.rho, p.g, k.volume), 1e-9), z = b.size / 2 + 0.12;
        g.arrow([f.x - 0.16, f.y, z], [f.x - 0.16, f.y - k.weight * scale, z], ROSE, 0.045, 'W');
        if (k.buoyancy > 0) g.arrow([f.x + 0.16, f.y, z], [f.x + 0.16, f.y + k.buoyancy * scale, z], AQUA, 0.045, 'Fb');
      }
    });
    g.label([0, 0.55, D / 2 + 0.2], `${fluidName(p.fluid, p.rho)} · ρ = ${fmt(p.rho, 4)} kg/m³`, 'dim');
  },
  drag: {
    plane: 'xy', start: (id, s) => { s.held = id; },
    move: (id, pt, s, p) => { const f = s.bodies.find((x) => x.id === id), b = blocks(p).find((x) => x.id === id); if (f && b) { f.y = clamp(pt[1], b.size / 2, 8.4); f.v = 0; } },
    end: (s) => { s.held = null; },
  },
  actions: [{ id: 'drop', label: 'Drop again', primary: true, run: (s) => { for (const f of s.bodies) { f.y = DROP; f.v = 0; } } }],
  inspect: (id, s, p) => { const b = blocks(p).find((x) => x.id === id), f = s.bodies.find((x) => x.id === id); if (!b || !f) return null; const k = status(f, b, p); return { title: b.name, subtitle: k.text, rows: [{ label: 'Mass', value: q(k.mass, 'kg', 4) }, { label: 'Density', value: q(b.density, 'kg/m³', 4) }, { label: 'Submerged', value: q(k.fraction * 100, '%') }, { label: 'Weight', value: q(k.weight, 'N', 4) }, { label: 'Buoyant force', value: q(k.buoyancy, 'N', 4) }], note: 'Drag the block to lift it or hold it under.' }; },
  equations: [
    { title: 'Archimedes’ principle', tex: 'F_b=\\rho_f\\,g\\,V_{\\text{sub}}', vars: [['F_b', 'buoyant force, upward', 'N'], ['\\rho_f', 'fluid density', 'kg/m³'], ['V_{\\text{sub}}', 'submerged volume', 'm³']] },
    { title: 'Floating equilibrium', tex: '\\dfrac{V_{\\text{sub}}}{V}=\\dfrac{\\rho_o}{\\rho_f}\\quad(\\rho_o<\\rho_f)', vars: [['\\rho_o', 'object density', 'kg/m³'], ['V', 'object volume', 'm³']] },
    { title: 'Motion model', tex: '(m+\\tfrac12\\rho_f V_{\\text{sub}})\\,\\dot v=F_b-mg-F_{\\text{drag}}', vars: [['v', 'vertical velocity, upward positive', 'm/s'], ['F_{\\text{drag}}', 'resistance opposing motion', 'N']] },
  ],
  assumptions: ['Cubes stay level and move only vertically; they do not collide with each other.', 'Added mass and drag coefficients are approximate, so the settling time is illustrative. Resting positions follow directly from the force balance.', 'No splashing, waves or surface tension; air buoyancy is neglected.'],
  learn: {
    observe: 'Light blocks bob up and settle partly submerged; dense blocks drop to the floor even though the water pushes up on them.', law: 'Archimedes’ principle together with Newton’s second law.',
    variables: 'The ratio of object density to fluid density decides the outcome. Size changes the forces but not the floating fraction.', why: 'Pressure is higher on the lower face than the upper face. The difference adds up to the weight of the displaced fluid.',
    world: 'Steel ships float because their hulls enclose air, making the average density less than water. Submarines pump ballast to match it.',
  },
  whatIfs: [
    { label: 'What if the tank held mercury?', note: 'Even steel floats.', apply: () => ({ fluid: 'mercury', rho: 13534 }) },
    { label: 'What if the fluid were ethanol?', note: 'Ice sinks.', apply: () => ({ fluid: 'ethanol', rho: 789 }) },
    { label: 'What if the first block doubled in size?', note: 'Same submerged fraction.', apply: (p) => ({ objects: blocks(p).map((b, i) => (i ? b : { ...b, size: Math.min(1.8, b.size * 2) })) }) },
    { label: 'What if gravity were switched off?', note: 'No weight and no buoyancy.', apply: () => ({ g: 0 }) },
  ],
  challenge: { title: 'Neutral buoyancy', prompt: 'Make the first object hang motionless, fully under water and clear of the bottom, with Earth gravity.',
    check: (s, p) => { const k = status(s.bodies[0], blocks(p)[0], p), match = Math.abs(blocks(p)[0].density - p.rho) / p.rho <= 0.005; const pass = p.g > 1 && match && k.fraction >= 0.999 && !k.onFloor && k.still && s.held === null; return { pass, status: !match ? 'Densities differ by more than 0.5 %.' : pass ? 'Hanging in balance' : 'Push it fully under and let it come to rest.' }; } },
});
