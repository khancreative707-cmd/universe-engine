import { defineExperiment, Params } from '../../../engine/simulation/types';
import { Charge, coulombForce, field, forceOn, potentialEnergy, fieldLine } from '../physics/em';
import { COULOMB } from '../../../data/constants';
import { Scene, SURF } from '../../../engine/renderer/scene';
import { V3, clamp } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';

export interface ChargeSpec { id: string; name: string; q: number; x: number; y: number }
const S = 4; // scene units per metre
const POS: V3 = [1, 0.32, 0.28], NEG: V3 = [0.22, 0.55, 1];
const toCharges = (list: ChargeSpec[]): Charge[] => list.map((c) => ({ x: c.x, y: c.y, q: c.q * 1e-6 }));
const at = (x: number, y: number, h = 0): V3 => [x * S, h, -y * S];
const lab = (g: Scene) => { g.studio(); g.tint = [0.28, 0.6, 1]; g.floor(-2.4, 30, [0.012, 0.02, 0.042], [0.11, 0.29, 0.68]); };
function drawCharge(g: Scene, c: ChargeSpec, selected: boolean, drag: boolean) {
  const pos = at(c.x, c.y), col = c.q >= 0 ? POS : NEG, r = 0.24 + 0.1 * Math.cbrt(Math.abs(c.q));
  g.sphere(pos, r, { color: col, emissive: 0.45, metal: 0.35, rough: 0.25 }, { id: c.id, drag, pick: r * 1.4 });
  g.sprite(pos, col, r * 3, 0.35);
  g.line([pos[0] - r * 0.5, r + 0.02, pos[2]], [pos[0] + r * 0.5, r + 0.02, pos[2]], [1, 1, 1], 2.5);
  if (c.q >= 0) g.line([pos[0], r + 0.02, pos[2] - r * 0.5], [pos[0], r + 0.02, pos[2] + r * 0.5], [1, 1, 1], 2.5);
  if (selected) g.circle(pos, r * 1.7, [1, 1, 1], 1.5, 0.85);
  g.label([pos[0], r + 0.5, pos[2]], `${c.name} ${c.q > 0 ? '+' : ''}${fmt(c.q)} µC`, 'name');
}
const lineCache = new Map<string, V3[][]>();
function fieldLines(list: ChargeSpec[], per: number) {
  const key = per + JSON.stringify(list.map((c) => [+c.x.toFixed(3), +c.y.toFixed(3), c.q]));
  let out = lineCache.get(key);
  if (!out) {
    out = [];
    const ch = toCharges(list), hasPos = list.some((c) => c.q > 0);
    for (const c of list) {
      if (c.q === 0 || (hasPos && c.q < 0)) continue;
      const n = Math.round(clamp(Math.abs(c.q) * per, 4, 40)), dir = c.q > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; out.push(fieldLine(ch, [c.x + 0.07 * Math.cos(a), c.y + 0.07 * Math.sin(a)], dir as 1 | -1, 0.045, 3.6, 380).map(([x, y]) => at(x, y))); }
    }
    // Lines that terminate on negative charges but originate far away.
    if (hasPos) { const net = list.reduce((s, c) => s + c.q, 0); if (net < 0) for (const c of list.filter((x) => x.q < 0)) { const n = Math.round(clamp(-net * per, 3, 24)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const l = fieldLine(ch, [c.x + 0.07 * Math.cos(a), c.y + 0.07 * Math.sin(a)], -1, 0.045, 3.6, 380); if (Math.hypot(...l[l.length - 1]) > 3.4) out.push(l.reverse().map(([x, y]) => at(x, y))); } } }
    if (lineCache.size > 12) lineCache.clear();
    lineCache.set(key, out);
  }
  return out;
}
function drawLines(g: Scene, lines: V3[][], time: number) {
  for (const l of lines) {
    g.polyline(l, [0.35, 0.65, 1], 1.4, 0.55, true);
    // Moving markers show the field direction (positive → negative).
    for (let i = (Math.floor(time * 18) % 22) + 4; i < l.length - 1; i += 22) g.line(l[i], l[i + 1], [0.75, 0.95, 1], 3.6, 0.95, true);
  }
}
let serial = 20;
const addCharge = (sign: number) => ({ label: sign > 0 ? 'Add + charge' : 'Add − charge', make: (p: Params) => { const n = serial++, i = p.charges.length, a = i * 2.4; return { id: 'q' + n, name: 'q' + n, q: sign, x: +(1.4 * Math.cos(a)).toFixed(2), y: +(1.1 * Math.sin(a)).toFixed(2) }; } });
const chargeParam = { key: 'charges', label: 'Charges', type: 'list' as const, itemName: 'charge', minItems: 1, maxItems: 10, adders: [addCharge(1), addCharge(-1)], fields: [{ key: 'q', label: 'Charge', unit: 'µC', min: -5, max: 5, step: 0.1 }, { key: 'x', label: 'x', unit: 'm', min: -2.5, max: 2.5, step: 0.01 }, { key: 'y', label: 'y', unit: 'm', min: -2, max: 2, step: 0.01 }] };
const moveCharge = (id: string, pt: V3, p: Params, set: (x: Params) => void) => set({ charges: (p.charges as ChargeSpec[]).map((c) => (c.id === id ? { ...c, x: +clamp(pt[0] / S, -2.5, 2.5).toFixed(2), y: +clamp(-pt[2] / S, -2, 2).toFixed(2) } : c)) });
const chargeInspect = (id: string, list: ChargeSpec[]) => {
  const i = list.findIndex((c) => c.id === id); if (i < 0) return null;
  const c = list[i], f = forceOn(toCharges(list), i), o = field(toCharges(list.filter((_, j) => j !== i)), c.x, c.y);
  return { title: `Charge ${c.name}`, subtitle: c.q > 0 ? 'Positive' : c.q < 0 ? 'Negative' : 'Neutral', rows: [{ label: 'Charge', value: q(c.q, 'µC') }, { label: 'Position', value: `${fmt(c.x)}, ${fmt(c.y)} m` }, { label: 'Net force', value: q(Math.hypot(...f), 'N', 4) }, { label: 'Force direction', value: Math.hypot(...f) ? q((Math.atan2(f[1], f[0]) * 180) / Math.PI, '°') : '—' }, { label: 'Field from the others', value: q(o.mag, 'V/m') }] };
};
const assumptionsStatic = ['Point charges in a vacuum; all field values are evaluated in the plane of the charges.', 'Within 2 cm of a charge the distance is clamped to avoid infinite values.', 'Field lines are a drawing convention: their direction shows the field and their crowding suggests strength. They are not physical strings, and a 2-D slice cannot show density exactly.'];

// ───────────────────────── 1. Electric charges
interface Move { pos: { x: number; y: number; vx: number; vy: number }[]; key: string }
export const chargesExp = defineExperiment<Move>({
  id: 'electric-charges', lab: 'electricity', name: 'Electric Charges', blurb: 'Add and drag charges, see the forces, then release them.', startPaused: true,
  params: [chargeParam, { key: 'lines', label: 'Field lines', type: 'toggle' }, { key: 'forces', label: 'Force arrows', type: 'toggle' }, { key: 'mass', label: 'Particle mass (when released)', type: 'range', unit: 'g', min: 5, max: 500, step: 5 }],
  defaults: { charges: [{ id: 'q1', name: 'q1', q: 2, x: -1, y: 0 }, { id: 'q2', name: 'q2', q: -2, x: 1, y: 0 }, { id: 'q3', name: 'q3', q: 1, x: 0.2, y: 1.1 }], lines: true, forces: true, mass: 50 },
  view: { target: [0, -0.3, 0], distance: 19, yaw: 0, pitch: 1.0 },
  clock: { dt: 0.002, rate: 0.6, unit: 's' },
  scaleNote: '1 m = 4 scene units. Press play to release the charges; reset returns them.',
  init: (p) => ({ pos: (p.charges as ChargeSpec[]).map((c) => ({ x: c.x, y: c.y, vx: 0, vy: 0 })), key: JSON.stringify(p.charges) }),
  update: (s, p) => { const key = JSON.stringify(p.charges); if (key !== s.key) { s.pos = (p.charges as ChargeSpec[]).map((c) => ({ x: c.x, y: c.y, vx: 0, vy: 0 })); s.key = key; } },
  step: (s, p, dt) => {
    const list = p.charges as ChargeSpec[], ch = s.pos.map((v, i) => ({ x: v.x, y: v.y, q: list[i].q * 1e-6 })), m = p.mass / 1000;
    const forces = ch.map((_, i) => forceOn(ch, i));
    s.pos.forEach((v, i) => {
      v.vx = (v.vx + (forces[i][0] / m) * dt) * (1 - 0.6 * dt); v.vy = (v.vy + (forces[i][1] / m) * dt) * (1 - 0.6 * dt);
      v.x += v.vx * dt; v.y += v.vy * dt;
      if (Math.abs(v.x) > 2.5) { v.x = clamp(v.x, -2.5, 2.5); v.vx *= -0.3; } if (Math.abs(v.y) > 2) { v.y = clamp(v.y, -2, 2); v.vy *= -0.3; }
    });
    // Touching particles stop approaching (soft contact).
    for (let i = 0; i < s.pos.length; i++) for (let j = i + 1; j < s.pos.length; j++) { const a = s.pos[i], b = s.pos[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6; if (d < 0.16) { const k = (0.16 - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; const vx = (a.vx + b.vx) / 2, vy = (a.vy + b.vy) / 2; a.vx = b.vx = vx; a.vy = b.vy = vy; } }
  },
  measure: (s, p) => {
    const list = live(s, p), ch = toCharges(list);
    return [
      { label: 'Net charge', value: q(list.reduce((t, c) => t + c.q, 0), 'µC'), raw: list.reduce((t, c) => t + c.q, 0) },
      { label: 'Electrostatic potential energy', value: q(potentialEnergy(ch), 'J', 4), raw: potentialEnergy(ch) },
      ...list.map((c, i) => { const f = forceOn(ch, i), m = Math.hypot(...f); return { label: `Force on ${c.name}`, value: q(m, 'N', 4), raw: m }; }),
    ];
  },
  draw: (s, p, g, c) => {
    lab(g); const list = live(s, p);
    if (p.lines) drawLines(g, fieldLines(c.simTime > 0 ? list.map((x) => ({ ...x, x: Math.round(x.x * 40) / 40, y: Math.round(x.y * 40) / 40 })) : list, 8), c.time);
    const ch = toCharges(list);
    list.forEach((x, i) => { drawCharge(g, x, c.selected === x.id, c.simTime === 0); if (p.forces) { const f = forceOn(ch, i), m = Math.hypot(...f); if (m > 1e-6) { const L = clamp(0.8 + Math.log10(m / 0.01), 0.25, 3), from = at(x.x, x.y, 0.05); g.arrow(from, [from[0] + (f[0] / m) * L, 0.05, from[2] - (f[1] / m) * L], [1, 0.8, 0.35], 0.045, `${fmt(m * 1000)} mN`); } } });
  },
  drag: { plane: 'xz', move: (id, pt, _s, p, set, t) => { if (t === 0) moveCharge(id, pt, p, set); } },
  inspect: (id, s, p) => chargeInspect(id, live(s, p)),
  equations: [{ title: 'Force by superposition', tex: '\\mathbf F_i=q_i\\sum_{j\\ne i}k\\,q_j\\,\\dfrac{\\mathbf r_i-\\mathbf r_j}{|\\mathbf r_i-\\mathbf r_j|^3}', vars: [['k', '8.988 × 10⁹', 'N·m²/C²'], ['q', 'charge', 'C'], ['\\mathbf r', 'position', 'm']] }, { title: 'Potential energy', tex: 'U=\\sum_{i<j}\\dfrac{kq_iq_j}{r_{ij}}', vars: [['U', 'energy stored in the arrangement', 'J']] }],
  assumptions: [...assumptionsStatic, 'Released particles move with drag (damping 0.6 s⁻¹) and no magnetic or radiation effects; arrow length is logarithmic.'],
  learn: { observe: 'Like charges push apart, opposite charges pull together, and the field reshapes as you move them.', law: 'Coulomb’s law added vectorially for every pair.', variables: 'Charge size scales force proportionally; distance weakens it as 1/r².', why: 'Each charge fills space with a field, and every other charge feels the sum of all of them.', world: 'The same forces hold ionic crystals together and steer toner in a laser printer.' },
  whatIfs: [{ label: 'What if one charge flipped sign?', note: 'Attraction becomes repulsion.', apply: (p) => ({ charges: p.charges.map((c: ChargeSpec, i: number) => (i === 0 ? { ...c, q: -c.q } : c)) }) }, { label: 'What if every charge doubled?', note: 'All forces become four times larger.', apply: (p) => ({ charges: p.charges.map((c: ChargeSpec) => ({ ...c, q: clamp(c.q * 2, -5, 5) })) }) }, { label: 'What if the particles were ten times lighter?', note: 'Same forces, ten times the acceleration on release.', apply: (p) => ({ mass: Math.max(5, Math.round(p.mass / 50) * 5) }) }],
  challenge: { title: 'Balance a charge', prompt: 'With at least three non-zero charges, position them so one of them feels almost no net force (under 0.5 mN).', check: (s, p) => { const list = live(s, p), nz = list.filter((c) => c.q !== 0), ch = toCharges(nz); const m = nz.length >= 3 ? Math.min(...nz.map((_, i) => Math.hypot(...forceOn(ch, i)))) : Infinity; return { pass: s !== null && m < 5e-4, status: nz.length < 3 ? 'Need three non-zero charges.' : `Smallest net force: ${fmt(m * 1000)} mN` }; } },
});
function live(s: Move, p: Params): ChargeSpec[] { return (p.charges as ChargeSpec[]).map((c, i) => ({ ...c, x: s.pos[i]?.x ?? c.x, y: s.pos[i]?.y ?? c.y })); }

// ───────────────────────── 2. Field explorer
const PRESETS: Record<string, ChargeSpec[]> = {
  dipole: [{ id: 'a', name: 'A', q: 2, x: -0.8, y: 0 }, { id: 'b', name: 'B', q: -2, x: 0.8, y: 0 }],
  like: [{ id: 'a', name: 'A', q: 2, x: -0.8, y: 0 }, { id: 'b', name: 'B', q: 2, x: 0.8, y: 0 }],
  quad: [{ id: 'a', name: 'A', q: 1.5, x: -0.8, y: 0.8 }, { id: 'b', name: 'B', q: -1.5, x: 0.8, y: 0.8 }, { id: 'c', name: 'C', q: 1.5, x: 0.8, y: -0.8 }, { id: 'd', name: 'D', q: -1.5, x: -0.8, y: -0.8 }],
  plates: Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, name: i < 5 ? '+' + (i + 1) : '−' + (i - 4), q: i < 5 ? 0.6 : -0.6, x: -1.2 + (i % 5) * 0.6, y: i < 5 ? 0.7 : -0.7 })),
};
const NX = 90, NY = 72, WX = 3, WY = 2.4;
export const fieldExplorer = defineExperiment<{ t: number }>({
  id: 'field-explorer', lab: 'electricity', name: 'Electric Field Explorer', blurb: 'Probe field strength and potential around charge arrangements.',
  params: [
    { key: 'preset', label: 'Arrangement', type: 'select', expand: (v) => ({ charges: PRESETS[v] }), options: [{ value: 'dipole', label: 'Dipole' }, { value: 'like', label: 'Two like charges' }, { value: 'quad', label: 'Quadrupole' }, { value: 'plates', label: 'Parallel rows (capacitor-like)' }] },
    chargeParam,
    { key: 'px', label: 'Probe x', type: 'range', unit: 'm', min: -2.5, max: 2.5, step: 0.01 }, { key: 'py', label: 'Probe y', type: 'range', unit: 'm', min: -2, max: 2, step: 0.01, hint: 'Drag the probe or the charges.' },
    { key: 'arrows', label: 'Field vectors', type: 'toggle' }, { key: 'lines', label: 'Field lines', type: 'toggle' }, { key: 'surface', label: 'Potential landscape', type: 'toggle' },
  ],
  defaults: { preset: 'dipole', charges: PRESETS.dipole, px: 0, py: 0.9, arrows: false, lines: true, surface: true },
  view: { target: [0, -0.5, 0], distance: 19, yaw: 0.2, pitch: 0.78 },
  clock: { dt: 0.02, rate: 1, unit: 's' },
  scaleNote: '1 m = 4 scene units. Surface height shows potential on a compressed (asinh) scale: hills are positive, wells negative.',
  init: () => ({ t: 0 }), step: () => {},
  measure: (_s, p) => { const f = field(toCharges(p.charges), p.px, p.py); return [{ label: 'Field strength at probe |E|', value: q(f.mag, 'V/m', 4), raw: f.mag, tone: 'good' }, { label: 'Field direction', value: f.mag ? q((Math.atan2(f.ey, f.ex) * 180) / Math.PI, '°') : '—' }, { label: 'E x / E y', value: `${fmt(f.ex)} / ${fmt(f.ey)} V/m` }, { label: 'Electric potential V', value: q(f.v, 'V', 4), raw: f.v }, { label: 'Force on a +1 nC test charge', value: q(f.mag * 1e-9, 'N') }, { label: 'Net source charge', value: q((p.charges as ChargeSpec[]).reduce((t, c) => t + c.q, 0), 'µC') }]; },
  draw: (_s, p, g, c) => {
    lab(g); const list = p.charges as ChargeSpec[], ch = toCharges(list);
    if (p.surface) {
      const pos = new Float32Array(NX * NY * 3), col = new Float32Array(NX * NY * 3), nor = new Float32Array(NX * NY * 3), idx = new Uint32Array((NX - 1) * (NY - 1) * 6);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const o = j * NX + i, x = -WX + (2 * WX * i) / (NX - 1), y = -WY + (2 * WY * j) / (NY - 1), v = field(ch, x, y, 0.12).v, h = Math.asinh(v / 8000);
        pos.set(at(x, y, -1.55 + h * 0.36), o * 3);
        const t = clamp(Math.abs(h) / 2.6, 0, 1), base = v >= 0 ? POS : NEG, band = Math.abs(((v / 4000) % 1 + 1) % 1 - 0.5) < 0.06 ? 0.09 : 0;
        col.set([0.012 + base[0] * t * 0.5 + band, 0.025 + base[1] * t * 0.5 + band, 0.06 + base[2] * t * 0.5 + band], o * 3);
      }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const o = j * NX + i, a = i > 0 ? o - 1 : o, b = i < NX - 1 ? o + 1 : o, d = j > 0 ? o - NX : o, u = j < NY - 1 ? o + NX : o;
        const sx = (pos[b * 3 + 1] - pos[a * 3 + 1]) / (pos[b * 3] - pos[a * 3]), sz = (pos[u * 3 + 1] - pos[d * 3 + 1]) / (pos[u * 3 + 2] - pos[d * 3 + 2]), l = Math.hypot(sx, 1, sz);
        nor.set([-sx / l, 1 / l, -sz / l], o * 3);
      }
      let n = 0; for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; idx.set([a, a + 1, a + NX, a + 1, a + NX + 1, a + NX], n); n += 6; }
      g.custom('potential', { positions: pos, normals: nor, colors: col, indices: idx }, { color: [1, 1, 1], surface: SURF.vertex, emissive: 0.5, rough: 0.45 });
    }
    if (p.arrows) for (let x = -2.4; x <= 2.41; x += 0.4) for (let y = -2; y <= 2.01; y += 0.4) { const f = field(ch, x, y); if (list.some((q0) => Math.hypot(q0.x - x, q0.y - y) < 0.25) || f.mag < 1) continue; const t = clamp((Math.log10(f.mag) - 2.5) / 2.5, 0, 1), L = 0.3 + 0.9 * t, a = at(x, y, 0.02); g.arrow(a, [a[0] + (f.ex / f.mag) * L, 0.02, a[2] - (f.ey / f.mag) * L], [0.2 + t * 0.8, 0.45 + t * 0.45, 1 - t * 0.5], 0.028); }
    if (p.lines) drawLines(g, fieldLines(list, 8), c.time);
    for (const x of list) drawCharge(g, x, c.selected === x.id, true);
    const f = field(ch, p.px, p.py), pp = at(p.px, p.py, 0.06);
    g.sphere(pp, 0.18, { color: [1, 0.95, 0.7], emissive: 0.8 }, { id: 'probe', drag: true, pick: 0.5 }); g.torus(pp, 0.34, { color: [1, 0.95, 0.7], surface: SURF.flat, emissive: 0.3 });
    if (f.mag > 0) g.arrow(pp, [pp[0] + (f.ex / f.mag) * 1.6, 0.06, pp[2] - (f.ey / f.mag) * 1.6], [1, 0.95, 0.6], 0.05, 'E');
    g.label([pp[0], 0.75, pp[2]], `${fmt(f.mag)} V/m · ${fmt(f.v)} V`, 'measure');
  },
  drag: { plane: 'xz', move: (id, pt, _s, p, set) => { if (id === 'probe') set({ px: +clamp(pt[0] / S, -2.5, 2.5).toFixed(2), py: +clamp(-pt[2] / S, -2, 2).toFixed(2) }); else moveCharge(id, pt, p, set); } },
  inspect: (id, _s, p) => (id === 'probe' ? { title: 'Field probe', rows: [{ label: '|E|', value: q(field(toCharges(p.charges), p.px, p.py).mag, 'V/m') }, { label: 'V', value: q(field(toCharges(p.charges), p.px, p.py).v, 'V') }], note: 'The probe is an ideal test point: it does not disturb the field.' } : chargeInspect(id, p.charges)),
  chart: (_s, p) => { const ch = toCharges(p.charges), pts: [number, number][] = []; for (let x = -2.5; x <= 2.501; x += 0.05) pts.push([x, field(ch, x, p.py, 0.1).v / 1000]); return { title: 'Potential along a horizontal line through the probe', x: 'x (m)', y: 'V (kV)', series: [{ name: 'V', pts }], marker: [p.px, field(ch, p.px, p.py, 0.1).v / 1000] }; },
  equations: [{ title: 'Field of point charges', tex: '\\mathbf E(\\mathbf r)=\\sum_j kq_j\\,\\dfrac{\\mathbf r-\\mathbf r_j}{|\\mathbf r-\\mathbf r_j|^3}', vars: [['E', 'electric field', 'V/m'], ['k', '8.988 × 10⁹', 'N·m²/C²']] }, { title: 'Potential', tex: 'V=\\sum_j\\dfrac{kq_j}{|\\mathbf r-\\mathbf r_j|},\\qquad \\mathbf E=-\\nabla V', vars: [['V', 'potential relative to infinity', 'V']] }],
  assumptions: assumptionsStatic,
  learn: { observe: 'Field arrows and lines run from positive to negative; they cross the potential contours at right angles.', law: 'Coulomb field with superposition.', variables: 'Charge values and positions set everything; the probe only reads.', why: 'Potential is energy per unit charge, and the field points the way it falls fastest.', world: 'Engineers map fields like this to stop sparks in high-voltage equipment and to design capacitive touchscreens.' },
  whatIfs: [{ label: 'What if both charges were positive?', note: 'A null point appears between them.', apply: () => ({ preset: 'like', charges: PRESETS.like }) }, { label: 'What if all charges doubled?', note: 'Field and potential double.', apply: (p) => ({ charges: p.charges.map((c: ChargeSpec) => ({ ...c, q: clamp(c.q * 2, -5, 5) })) }) }, { label: 'What if four charges alternated in a square?', note: 'The field cancels at the centre.', apply: () => ({ preset: 'quad', charges: PRESETS.quad }) }],
  challenge: { title: 'Find the dead spot', prompt: 'With at least two non-zero charges, move the probe to a point where the field is below 150 V/m (the like-charge arrangement has one).', check: (_s, p) => { const nz = (p.charges as ChargeSpec[]).filter((c) => c.q !== 0), f = field(toCharges(p.charges), p.px, p.py).mag, inside = Math.hypot(p.px, p.py) < 1.6; return { pass: nz.length >= 2 && inside && f < 150, status: !inside ? 'Search within 1.6 m of the centre.' : `|E| = ${fmt(f)} V/m` }; } },
});

// ───────────────────────── 3. Coulomb's law
export const coulombExp = defineExperiment<{ t: number }>({
  id: 'coulombs-law', lab: 'electricity', name: 'Coulomb’s Law', blurb: 'Measure the force between two charges as you change charge and distance.',
  params: [{ key: 'q1', label: 'Charge 1', type: 'range', unit: 'µC', min: -10, max: 10, step: 0.1 }, { key: 'q2', label: 'Charge 2', type: 'range', unit: 'µC', min: -10, max: 10, step: 0.1 }, { key: 'r', label: 'Separation', type: 'range', unit: 'm', min: 0.1, max: 3, step: 0.001, hint: 'Drag either sphere.' }],
  defaults: { q1: 3, q2: -2, r: 1.5 },
  view: { target: [0, 0, 0], distance: 17, yaw: 0, pitch: 0.4 },
  scaleNote: '1 m = 4 scene units. Arrow length is logarithmic.',
  init: () => ({ t: 0 }),
  measure: (_s, p) => { const F = coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, p.r), sign = p.q1 * p.q2; return [{ label: 'Force on each charge', value: q(F, 'N', 4), raw: F, tone: 'good' }, { label: 'Interaction', value: sign > 0 ? 'Repulsive' : sign < 0 ? 'Attractive' : 'None' }, { label: 'Separation', value: q(p.r, 'm'), raw: p.r }, { label: 'Potential energy', value: q((COULOMB * p.q1 * p.q2 * 1e-12) / p.r, 'J', 4) }, { label: 'Field of q₁ at q₂', value: q((COULOMB * Math.abs(p.q1) * 1e-6) / p.r ** 2, 'V/m') }]; },
  draw: (_s, p, g, c) => {
    lab(g); const a: ChargeSpec = { id: 'q1', name: 'q₁', q: p.q1, x: -p.r / 2, y: 0 }, b: ChargeSpec = { id: 'q2', name: 'q₂', q: p.q2, x: p.r / 2, y: 0 };
    drawLines(g, fieldLines([a, b].filter((x) => x.q !== 0), 6), c.time);
    drawCharge(g, a, c.selected === 'q1', true); drawCharge(g, b, c.selected === 'q2', true);
    const F = coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, p.r), s = Math.sign(p.q1 * p.q2);
    if (s !== 0) { const L = clamp(1.1 + 0.9 * Math.log10(F / 0.02), 0.25, 3.5); for (const [x, dir] of [[a, -s], [b, s]] as [ChargeSpec, number][]) { const from: V3 = [x.x * S, -0.01, 0.75]; g.arrow(from, [from[0] + dir * L, -0.01, 0.75], [1, 0.8, 0.35], 0.06, `${fmt(F)} N`); } }
    g.measureLine([a.x * S, -1.1, 0], [b.x * S, -1.1, 0], `r = ${fmt(p.r)} m`);
  },
  drag: { plane: 'xy', move: (_id, pt, _s, _p, set) => set({ r: +clamp((Math.abs(pt[0]) * 2) / S, 0.1, 3).toFixed(2) }) },
  inspect: (id, _s, p) => ({ title: id === 'q1' ? 'Charge 1' : 'Charge 2', rows: [{ label: 'Charge', value: q(id === 'q1' ? p.q1 : p.q2, 'µC') }, { label: 'Elementary charges', value: fmt(((id === 'q1' ? p.q1 : p.q2) * 1e-6) / 1.602176634e-19) }, { label: 'Force felt', value: q(coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, p.r), 'N') }] }),
  chart: (_s, p) => { const pts: [number, number][] = []; for (let r = Math.max(0.1, p.r * 0.4); r <= Math.min(3.2, p.r * 2.5); r += 0.02) pts.push([r, coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, r)]); return { title: 'Inverse-square falloff', x: 'r (m)', y: 'F (N)', series: [{ name: 'F', pts }], marker: [p.r, coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, p.r)] }; },
  equations: [{ title: 'Coulomb’s law', tex: 'F=k\\,\\dfrac{|q_1q_2|}{r^2}', vars: [['F', 'force magnitude on each charge', 'N'], ['k', '8.988 × 10⁹', 'N·m²/C²'], ['q_1,q_2', 'charges', 'C'], ['r', 'separation', 'm']] }],
  assumptions: ['Point charges at rest in a vacuum.', 'The spheres are drawn with finite size, but the formula uses centre separation.'],
  learn: { observe: 'Two equal and opposite force arrows that grow quickly as the charges approach.', law: 'Coulomb’s law: the force between point charges grows with their product and falls with the square of their separation.', variables: 'F is proportional to each charge and to 1/r². The signs decide push or pull.', why: 'The field of a point charge spreads over a sphere, thinning with its area.', world: 'The same form as gravity, but between a proton and electron it is about 10³⁹ times stronger.' },
  whatIfs: [{ label: 'What if the distance halved?', note: 'Four times the force.', apply: (p) => ({ r: Math.max(0.1, p.r / 2) }) }, { label: 'What if q₁ doubled?', note: 'Twice the force.', apply: (p) => ({ q1: clamp(p.q1 * 2, -10, 10) }) }, { label: 'What if the signs matched?', note: 'Attraction turns to repulsion.', apply: (p) => ({ q2: Math.abs(p.q2) * Math.sign(p.q1 || 1) }) }],
  challenge: { title: 'One newton apart', prompt: 'Make the two charges repel with a force of 1.00 N (±0.01 N).', check: (_s, p) => { const F = coulombForce(p.q1 * 1e-6, p.q2 * 1e-6, p.r); return { pass: p.q1 * p.q2 > 0 && Math.abs(F - 1) <= 0.01, status: `${fmt(F, 4)} N, ${p.q1 * p.q2 > 0 ? 'repulsive' : 'not repulsive'}` }; } },
});
