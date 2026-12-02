import { defineExperiment, Params } from '../../../engine/simulation/types';
import { poiseuille, profile, LAMINAR_LIMIT, FLUIDS } from '../physics/fluids';
import { V3 } from '../../../engine/math/vec';
import { fmt, q } from '../../../utils/format';
import { SURF } from '../../../engine/renderer/scene';
import { chamber, fluidSelect, AQUA, AMBER, PALE, ROSE } from './shared';

const flow = (p: Params) => poiseuille(p.mu, p.rho, p.R / 1000, p.L, p.dp);
const visualRadius = (p: Params) => 0.8 + (p.R / 50) * 1.9;
const RINGS = 9, PER = 14, Y = 3.6, HALF = 8;
/** Distance travelled by the centre-line dye since it was released, in scene units. */
interface State { travel: number }
const name = (p: Params) => (FLUIDS[p.fluid] && Math.abs(FLUIDS[p.fluid].viscosity - p.mu) / p.mu < 0.001 ? FLUIDS[p.fluid].label : 'Custom fluid');
export const viscosityExp = defineExperiment<State>({
  id: 'viscosity', lab: 'fluids', name: 'Flow & Viscosity', blurb: 'Drive thick and thin liquids through a pipe and watch the velocity profile.',
  params: [
    fluidSelect(['water', 'ethanol', 'oil', 'glycerin', 'honey', 'air'], true),
    { key: 'mu', label: 'Viscosity', type: 'range', unit: 'Pa·s', min: 0.00001, max: 20, step: 0.000001, log: true },
    { key: 'rho', label: 'Density', type: 'range', unit: 'kg/m³', min: 1, max: 1500, step: 0.1, log: true },
    { key: 'dp', label: 'Pressure difference', type: 'range', unit: 'Pa', min: 1, max: 200000, step: 1, log: true },
    { key: 'R', label: 'Pipe radius', type: 'range', unit: 'mm', min: 1, max: 50, step: 0.1 },
    { key: 'L', label: 'Pipe length', type: 'range', unit: 'm', min: 0.5, max: 20, step: 0.1 },
  ],
  defaults: { fluid: 'water', mu: 0.001002, rho: 998, dp: 100, R: 5, L: 2 },
  view: { target: [0, 3.4, 0], distance: 17, yaw: 0.18, pitch: 0.18 },
  clock: { dt: 0.005, rate: 1, unit: 's' },
  scaleNote: 'The centre-line dye crosses the drawn pipe in a fixed time so slow and fast flows stay visible. Read real speeds in the measurements.',
  init: () => ({ travel: 0 }),
  step: (s, p, dt) => { if (flow(p).centre > 0) s.travel = (s.travel + 4 * dt) % (HALF * 2 * 1.35); },
  measure: (_s, p) => {
    const f = flow(p);
    return [
      { label: 'Flow rate Q', value: q(f.flow * 1000, 'L/s', 4), raw: f.flow, tone: f.laminar ? 'good' : 'bad' },
      { label: 'Centre-line speed', value: q(f.centre, 'm/s', 4), raw: f.centre }, { label: 'Mean speed', value: q(f.mean, 'm/s', 4), raw: f.mean },
      { label: 'Reynolds number', value: fmt(f.reynolds, 4), raw: f.reynolds, tone: f.laminar ? 'good' : 'bad' },
      { label: 'Wall shear stress', value: q(f.wallShear, 'Pa', 4) }, { label: 'Power needed Δp·Q', value: q(p.dp * f.flow, 'W') },
      { label: 'Time to cross the pipe (centre)', value: f.centre > 0 ? q(p.L / f.centre, 's') : '—' },
      { label: 'Flow regime', value: f.laminar ? 'Laminar: Poiseuille applies' : 'Likely turbulent: these laminar values over-predict the flow', tone: f.laminar ? 'good' : 'bad' },
    ];
  },
  draw: (s, p, g) => {
    chamber(g, -0.2);
    const f = flow(p), R = visualRadius(p), tint: V3 = p.fluid === 'honey' ? [0.85, 0.5, 0.08] : p.fluid === 'oil' ? [0.7, 0.65, 0.12] : [0.12, 0.5, 0.85];
    g.cylinder([-HALF, Y, 0], [HALF, Y, 0], R, { color: tint, surface: SURF.glass, opacity: 0.1, emissive: 0.03 }, { id: 'pipe', pick: R });
    for (const x of [-HALF, HALF]) g.torus([x, Y, 0], R + 0.05, { color: [0.42, 0.47, 0.58], metal: 0.9, rough: 0.3 }, [0, 0, Math.PI / 2], true);
    for (const x of [-6, 6]) g.cylinder([x, 0, 0], [x, Y - R, 0], 0.18, { color: [0.25, 0.3, 0.42], metal: 0.85, rough: 0.35 });
    for (const dy of [-R, R]) g.line([-HALF, Y + dy, 0], [HALF, Y + dy, 0], PALE, 1.6, 0.8, true);
    g.dashed([-HALF, Y, 0], [HALF, Y, 0], PALE, 0.3, 1, 0.3);
    const col = f.laminar ? AQUA : ROSE;
    // Dye sheet released at the inlet: it stretches into the velocity profile.
    for (const released of [0, HALF * 2 * 0.675]) {
      const t = (s.travel + released) % (HALF * 2 * 1.35), line: V3[] = [];
      for (let i = -RINGS; i <= RINGS; i++) {
        const frac = i / RINGS, x = -HALF + t * (1 - frac * frac);
        if (x <= HALF) line.push([x, Y + frac * R * 0.98, 0]);
        for (let k = 0; k < PER; k++) { const a = (k / PER) * Math.PI * 2, rr = Math.abs(frac) * R * 0.97; if (i >= 0 && x <= HALF) g.sprite([x, Y + Math.cos(a) * rr, Math.sin(a) * rr], col, 0.065, 0.55); }
      }
      g.polyline(line, col, 2.5, 0.9, true);
    }
    // Velocity profile arrows
    const x0 = -2.5, len = f.centre > 0 ? 4 : 0;
    const curve: V3[] = [];
    for (let i = -10; i <= 10; i++) { const frac = i / 10, u = f.centre > 0 ? profile(f.centre, Math.abs(frac), 1) / f.centre : 0, y = Y + frac * R; curve.push([x0 + u * len, y, R * 0.02]); if (Math.abs(i) < 10 && i % 2 === 0 && u > 0) g.arrow([x0, y, 0], [x0 + u * len, y, 0], AMBER, 0.03); }
    g.polyline(curve, AMBER, 2.2, 0.95); g.line([x0, Y - R, 0], [x0, Y + R, 0], AMBER, 1.5, 0.8);
    g.label([x0 + len + 0.2, Y + 0.35, 0], `u max ${fmt(f.centre)} m/s`, 'measure');
    g.measureLine([HALF + 0.6, Y, 0], [HALF + 0.6, Y + R, 0], `R = ${fmt(p.R)} mm`);
    g.measureLine([-HALF, Y - R - 0.6, 0], [HALF, Y - R - 0.6, 0], `L = ${fmt(p.L)} m · Δp = ${fmt(p.dp, 4)} Pa`);
    g.label([-HALF + 1.5, Y + R + 0.6, 0], `${name(p)} · Re ${fmt(f.reynolds, 3)}${f.laminar ? '' : ' · turbulent, model invalid'}`, 'name');
  },
  inspect: (_id, _s, p) => ({ title: 'Pipe', rows: [{ label: 'Radius', value: q(p.R, 'mm') }, { label: 'Length', value: q(p.L, 'm') }, { label: 'Fluid', value: name(p) }, { label: 'Viscosity', value: q(p.mu, 'Pa·s') }] }),
  chart: (_s, p) => { const f = flow(p), pts: [number, number][] = []; for (let i = -40; i <= 40; i++) { const r = (i / 40) * p.R; pts.push([r, profile(f.centre, r, p.R)]); } return { title: f.laminar ? 'Velocity across the pipe' : 'Laminar prediction (not valid here)', x: 'distance from axis (mm)', y: 'u (m/s)', series: [{ name: 'u(r)', pts }] }; },
  equations: [
    { title: 'Velocity profile', tex: 'u(r)=\\dfrac{\\Delta p}{4\\mu L}\\left(R^2-r^2\\right)', vars: [['u', 'speed at distance r from the axis', 'm/s'], ['\\Delta p', 'pressure difference', 'Pa'], ['\\mu', 'dynamic viscosity', 'Pa·s'], ['R', 'pipe radius', 'm'], ['L', 'pipe length', 'm']] },
    { title: 'Hagen–Poiseuille flow rate', tex: 'Q=\\dfrac{\\pi R^4\\,\\Delta p}{8\\mu L}', vars: [['Q', 'volume flow rate', 'm³/s']] },
    { title: 'Reynolds number', tex: '\\mathrm{Re}=\\dfrac{\\rho\\,\\bar v\\,(2R)}{\\mu}', vars: [['\\bar v', 'mean speed', 'm/s'], ['\\rho', 'density', 'kg/m³']] },
  ],
  assumptions: ['Fully developed, steady, laminar flow of a Newtonian fluid in a straight round pipe.', `Re = ${LAMINAR_LIMIT} is used as the warning threshold; real transition depends on disturbances.`, 'Entrance effects are ignored. This is an analytic solution, not computational fluid dynamics.', 'Viscosities are approximate values near 20 °C.'],
  learn: {
    observe: 'A flat sheet of dye stretches into a parabola: fastest in the middle, stationary at the walls.', law: 'Newton’s law of viscosity gives the Hagen–Poiseuille solution.',
    variables: 'Flow rate rises with pressure difference, falls with viscosity and length, and grows with the fourth power of radius.', why: 'Layers of fluid drag on their neighbours. The layer touching the wall does not move, so speed builds up toward the centre.',
    world: 'A slightly narrowed artery needs far more pressure for the same blood flow because of the fourth-power rule.',
  },
  whatIfs: [
    { label: 'What if the radius doubled?', note: 'Poiseuille predicts sixteen times the flow, but check whether it stays laminar.', apply: (p) => ({ R: Math.min(50, p.R * 2) }) },
    { label: 'What if it were honey?', note: 'Ten thousand times slower than water.', apply: () => ({ fluid: 'honey', mu: 10, rho: 1420 }) },
    { label: 'What if the pressure were ten times higher?', note: 'Check the Reynolds number.', apply: (p) => ({ dp: Math.min(200000, p.dp * 10) }) },
    { label: 'What if the pipe were twice as long?', note: 'Half the flow.', apply: (p) => ({ L: Math.min(20, p.L * 2) }) },
  ],
  challenge: { title: 'One litre per second', prompt: 'Deliver 1.00 L/s (±2 %) while the flow stays laminar.',
    check: (_s, p) => { const f = flow(p), l = f.flow * 1000; return { pass: Math.abs(l - 1) <= 0.02 && f.laminar, status: `Q = ${fmt(l, 3)} L/s, Re = ${fmt(f.reynolds, 3)}${f.laminar ? '' : ' (turbulent)'}` }; } },
});
