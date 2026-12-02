import { defineExperiment, Params } from '../../../engine/simulation/types';
import { solveCircuit, Circuit } from '../physics/em';
import { Scene } from "../../../engine/renderer/scene";
import { V3, add, scale, sub, len, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

export interface R { id: string; name: string; resistance: number; closed: boolean }
const circuit = (p: Params): Circuit => ({ emf: p.emf, internal: p.internal, series: p.series, closed: p.closed, branches: p.branches as R[] });
const wireMat = { color: [0.72, 0.42, 0.18] as V3, metal: 0.95, rough: 0.3 };
const wire = (g: Scene, a: V3, b: V3) => { g.cylinder(a, b, 0.07, wireMat); g.sphere(b, 0.085, wireMat); g.sphere(a, 0.085, wireMat); };
/** Charges drifting from a to b; phase advances with the current, so speed is proportional to I. */
function flow(g: Scene, a: V3, b: V3, phase: number) {
  const L = len(sub(b, a)), gap = 0.65;
  for (let d = ((phase % gap) + gap) % gap; d < L; d += gap) { const p = add(a, scale(sub(b, a), d / L)); g.sprite(add(p, [0, 0.02, 0]), [0.35, 0.9, 1], 0.22, 0.95); }
}
function resistor(g: Scene, c: V3, along: 'x' | 'z', R: number, power: number, id: string, label: string) {
  const d: V3 = along === 'x' ? [0.8, 0, 0] : [0, 0, 0.8], a = sub(c, d), b = add(c, d);
  const glow = clamp(Math.log10(1 + power) * 0.55, 0, 1.3);
  g.cylinder(a, b, 0.3, { color: [0.55 + glow * 0.4, 0.43, 0.28], rough: 0.55, emissive: glow * 0.8 }, { id, pick: 0.8 });
  const digits = Math.max(0, R), e = digits >= 10 ? Math.floor(Math.log10(digits)) - 1 : 0, two = Math.round(digits / 10 ** e);
  const BAND: V3[] = [[0.01, 0.01, 0.01], [0.2, 0.07, 0.02], [0.8, 0.03, 0.02], [0.9, 0.22, 0.01], [0.9, 0.75, 0.02], [0.05, 0.45, 0.08], [0.03, 0.12, 0.75], [0.3, 0.05, 0.55], [0.25, 0.25, 0.25], [0.9, 0.9, 0.9]];
  [Math.floor(two / 10) % 10, two % 10, Math.max(0, e) % 10].forEach((n, i) => { const t = -0.45 + i * 0.35, p = add(c, scale(d, t)); g.cylinder(sub(p, scale(d, 0.06)), add(p, scale(d, 0.06)), 0.315, { color: BAND[n], rough: 0.5 }); });
  if (glow > 0.15) g.sprite(c, [1, 0.5, 0.18], 0.8 + glow, glow * 0.4);
  g.label(add(c, [0, 0.85, 0]), label, 'measure');
}
let serial = 10;
export const circuitExp = defineExperiment<{ main: number; branch: number[] }>({
  id: 'simple-circuits', lab: 'electricity', name: 'Simple Circuits', blurb: 'Wire series and parallel resistors to a battery and read every current.',
  params: [
    { key: 'emf', label: 'Battery EMF', type: 'range', unit: 'V', min: 0, max: 48, step: 0.1 }, { key: 'internal', label: 'Internal resistance', type: 'range', unit: 'Ω', min: 0.1, max: 10, step: 0.1 },
    { key: 'series', label: 'Series resistor', type: 'range', unit: 'Ω', min: 0, max: 200, step: 0.5 }, { key: 'closed', label: 'Main switch closed', type: 'toggle' },
    { key: 'branches', label: 'Parallel branches', type: 'list', itemName: 'branch', minItems: 0, maxItems: 5, fields: [{ key: 'resistance', label: 'Resistance', unit: 'Ω', min: 1, max: 500, step: 1 }, { key: 'closed', label: 'Branch connected', unit: '', min: 0, max: 1, step: 1, type: 'toggle' }], adders: [{ label: 'Add parallel resistor', make: () => { const n = serial++; return { id: 'R' + n, name: 'Branch ' + n, resistance: 47, closed: true }; } }] },
  ],
  defaults: { emf: 12, internal: 0.5, series: 10, closed: true, branches: [{ id: 'R1', name: 'R1', resistance: 60, closed: true }, { id: 'R2', name: 'R2', resistance: 30, closed: true }] },
  view: { target: [0, 0, 0], distance: 18, yaw: 0, pitch: 0.95 },
  clock: { dt: 0.01, rate: 1, unit: 's' },
  scaleNote: 'Dots show conventional current (positive to negative). Their speed is proportional to current, capped for readability; real electron drift is far slower and opposite.',
  init: () => ({ main: 0, branch: [0, 0, 0, 0, 0] }),
  step: (s, p, dt) => { const k = solveCircuit(circuit(p)), v = (i: number) => Math.sign(i) * Math.min(7, Math.abs(i) * 5); s.main += v(k.current) * dt; k.branches.forEach((b, i) => (s.branch[i] += v(b.current) * dt)); },
  measure: (_s, p) => {
    const k = solveCircuit(circuit(p));
    return [
      { label: 'Circuit', value: k.open ? 'Open: no current' : k.current > 5 ? 'Very high current: near short circuit' : 'Closed', tone: k.open ? 'warn' : k.current > 5 ? 'bad' : 'good' },
      { label: 'Total current I = V/R', value: q(k.current, 'A', 4), raw: k.current }, { label: 'Equivalent resistance (with internal)', value: q(k.rTotal, 'Ω', 4), raw: k.rTotal },
      { label: 'Battery terminal voltage', value: q(k.vTerminal, 'V', 4), raw: k.vTerminal }, { label: 'Voltage across series resistor', value: q(k.vSeries, 'V', 4) }, { label: 'Voltage across parallel group', value: q(k.vParallel, 'V', 4), raw: k.vParallel },
      ...(p.branches as R[]).map((b, i) => ({ label: `${b.name} (${fmt(b.resistance)} Ω)`, value: `${fmt(k.branches[i].current)} A · ${fmt(k.branches[i].power)} W`, raw: k.branches[i].current })),
      { label: 'Power from battery', value: q(k.powerSource, 'W', 4), raw: k.powerSource }, { label: 'Power lost inside battery', value: q(k.powerInternal, 'W') },
    ];
  },
  draw: (s, p, g) => {
    g.studio(); g.tint = [0.28, 0.6, 1]; g.floor(-1.6, 28, [0.012, 0.02, 0.042], [0.11, 0.29, 0.68]);
    g.box([0, -0.75, 0], [18, 0.35, 11], { color: [0.014, 0.05, 0.075], metal: 0.35, rough: 0.4 });
    const k = solveCircuit(circuit(p)), br = p.branches as R[];
    const x0 = -7, xS = br.length ? 1.2 : 6.5, zT = -3.5, zB = 3.5;
    // Battery on the left edge: positive terminal at the back.
    g.cylinder([x0, 0, -1.2], [x0, 0, 1.2], 0.65, { color: [0.08, 0.1, 0.16], metal: 0.7, rough: 0.35 }, { id: 'battery', pick: 1.2 });
    g.cylinder([x0, 0, -1.55], [x0, 0, -1.2], 0.5, { color: [0.9, 0.25, 0.2], metal: 0.6, rough: 0.3 }); g.cylinder([x0, 0, 1.2], [x0, 0, 1.45], 0.55, { color: [0.18, 0.4, 0.85], metal: 0.6, rough: 0.3 });
    g.label([x0, 1.25, 0], `${fmt(p.emf)} V (r = ${fmt(p.internal)} Ω)`, 'name'); g.label([x0 - 1, 0.2, -1.7], '+', 'name'); g.label([x0 - 1, 0.2, 1.7], '−', 'name');
    wire(g, [x0, 0, -1.55], [x0, 0, zT]);
    // Switch on the top rail.
    wire(g, [x0, 0, zT], [-5.2, 0, zT]);
    const tip: V3 = p.closed ? [-3.8, 0.1, zT] : [-4.2, 1.1, zT];
    g.cylinder([-5.2, 0.1, zT], tip, 0.1, { color: [0.8, 0.83, 0.9], metal: 0.95, rough: 0.2 }, { id: 'switch', pick: 0.9 }); g.sphere([-3.8, 0, zT], 0.18, wireMat); g.label([-4.5, 1.5, zT], p.closed ? 'switch closed' : 'switch open', 'dim');
    wire(g, [-3.8, 0, zT], [-2.4, 0, zT]); resistor(g, [-1.6, 0, zT], 'x', p.series, k.powerSeries, 'series', `${fmt(p.series)} Ω · ${fmt(k.vSeries)} V`);
    wire(g, [-0.8, 0, zT], [xS, 0, zT]);
    // Ammeter on the return rail.
    wire(g, [xS, 0, zB], [-1.2, 0, zB]); wire(g, [-3.2, 0, zB], [x0, 0, zB]); wire(g, [x0, 0, zB], [x0, 0, 1.45]);
    g.cylinder([-2.2, -0.3, zB], [-2.2, 0.35, zB], 1, { color: [0.78, 0.82, 0.9], metal: 0.3, rough: 0.35 }, { id: 'ammeter' });
    const ang = -1 + 2 * clamp(k.current / 2, 0, 1); g.line([-2.2, 0.38, zB + 0.4], [-2.2 + Math.sin(ang) * 0.9, 0.38, zB + 0.4 - Math.cos(ang) * 0.9], [0.95, 0.15, 0.1], 3);
    g.label([-2.2, 1.0, zB], `ammeter ${fmt(k.current)} A (full scale 2 A)`, 'measure');
    flow(g, [x0, 0, -1.55], [x0, 0, zT], s.main); flow(g, [x0, 0, zT], [xS, 0, zT], s.main); flow(g, [xS, 0, zB], [x0, 0, zB], s.main); flow(g, [x0, 0, zB], [x0, 0, 1.45], s.main);
    if (!br.length) { wire(g, [xS, 0, zT], [xS, 0, zB]); flow(g, [xS, 0, zT], [xS, 0, zB], s.main); }
    br.forEach((b, i) => {
      const x = xS + i * (br.length > 3 ? 1.8 : 2.8), rest = k.branches.slice(i).reduce((t, v) => t + v.current, 0);
      if (i > 0) { const prev = xS + (i - 1) * (br.length > 3 ? 1.8 : 2.8); wire(g, [prev, 0, zT], [x, 0, zT]); wire(g, [x, 0, zB], [prev, 0, zB]); const ph = s.main * (k.current ? rest / k.current : 0); flow(g, [prev, 0, zT], [x, 0, zT], ph); flow(g, [x, 0, zB], [prev, 0, zB], ph); }
      wire(g, [x, 0, zT], [x, 0, b.closed ? -0.8 : -2]); wire(g, [x, 0, 0.8], [x, 0, zB]);
      if (!b.closed) { wire(g, [x, 0, -0.8], [x, 0, -1.2]); g.line([x, 0, -2], [x + 0.5, 0.8, -1.4], [0.8, 0.85, 0.95], 4); }
      resistor(g, [x, 0, 0], 'z', b.resistance, k.branches[i].power, b.id, `${b.name}: ${fmt(k.branches[i].current)} A`);
      flow(g, [x, 0, zT], [x, 0, -0.8], s.branch[i]); flow(g, [x, 0, 0.8], [x, 0, zB], s.branch[i]);
    });
  },
  inspect: (id, _s, p) => {
    const k = solveCircuit(circuit(p)), i = (p.branches as R[]).findIndex((b) => b.id === id);
    if (i >= 0) { const b = p.branches[i] as R, v = k.branches[i]; return { title: b.name, subtitle: 'Parallel resistor', rows: [{ label: 'Resistance', value: q(b.resistance, 'Ω') }, { label: 'Voltage', value: q(v.voltage, 'V') }, { label: 'Current', value: q(v.current, 'A') }, { label: 'Power', value: q(v.power, 'W') }] }; }
    if (id === 'series') return { title: 'Series resistor', rows: [{ label: 'Resistance', value: q(p.series, 'Ω') }, { label: 'Voltage', value: q(k.vSeries, 'V') }, { label: 'Current', value: q(k.current, 'A') }, { label: 'Power', value: q(k.powerSeries, 'W') }] };
    if (id === 'battery') return { title: 'Battery', rows: [{ label: 'EMF', value: q(p.emf, 'V') }, { label: 'Terminal voltage', value: q(k.vTerminal, 'V') }, { label: 'Current', value: q(k.current, 'A') }] };
    return { title: id === 'switch' ? 'Switch' : 'Ammeter', rows: [{ label: 'Current through it', value: q(k.current, 'A') }], note: id === 'switch' ? 'Use the “Main switch closed” control to open or close it.' : 'Ideal ammeter with zero resistance.' };
  },
  chart: (_s, p) => { const pts: [number, number][] = []; for (let v = 0; v <= 48; v += 2) pts.push([v, solveCircuit(circuit({ ...p, emf: v })).current]); return { title: 'Current against battery voltage', x: 'EMF (V)', y: 'I (A)', series: [{ name: 'I', pts }], marker: [p.emf, solveCircuit(circuit(p)).current] }; },
  equations: [{ title: 'Ohm’s law', tex: 'V=IR', vars: [['V', 'potential difference', 'V'], ['I', 'current', 'A'], ['R', 'resistance', 'Ω']] }, { title: 'Combining resistors', tex: 'R_{\\text{series}}=R_1+R_2,\\qquad \\dfrac{1}{R_{\\parallel}}=\\sum\\dfrac1{R_i}', vars: [['R', 'resistance', 'Ω']] }, { title: 'This circuit', tex: 'I=\\dfrac{\\mathcal E}{r+R_s+R_{\\parallel}},\\qquad P=I^2R', vars: [['\\mathcal E', 'battery EMF', 'V'], ['r', 'internal resistance', 'Ω'], ['P', 'power', 'W']] }],
  assumptions: ['Steady direct current; ideal wires, switch and ammeter.', 'Resistances do not change with temperature.', 'The layout is limited to one series resistor feeding up to five parallel branches.'],
  learn: { observe: 'The current splits among branches, more through the smaller resistance, and recombines.', law: 'Ohm’s law with Kirchhoff’s current and voltage laws.', variables: 'Adding parallel branches lowers total resistance and raises battery current. Internal resistance causes the terminal voltage to sag.', why: 'Charge is conserved at junctions, and parallel branches share the same voltage.', world: 'Household sockets are wired in parallel so each appliance gets full voltage; a car’s lights dim when the starter draws a large current.' },
  whatIfs: [{ label: 'What if the voltage doubled?', note: 'Every current doubles.', apply: (p) => ({ emf: Math.min(48, p.emf * 2) }) }, { label: 'What if the series resistor were removed?', note: 'More voltage reaches the branches.', apply: () => ({ series: 0 }) }, { label: 'What if one branch broke?', note: 'Total current falls.', apply: (p) => ({ branches: p.branches.map((b: R, i: number) => (i === 0 ? { ...b, closed: false } : b)) }) }, { label: 'What if the battery were worn out?', note: 'High internal resistance.', apply: () => ({ internal: 10 }) }],
  challenge: { title: 'Half an amp', prompt: 'With the switch closed and at least two connected branches, set the total current to 0.500 A (±0.005 A).', check: (_s, p) => { const k = solveCircuit(circuit(p)), n = (p.branches as R[]).filter((b) => b.closed).length; return { pass: p.closed && n >= 2 && Math.abs(k.current - 0.5) <= 0.005, status: `I = ${k.current.toFixed(4)} A with ${n} connected branch(es)` }; } },
});
