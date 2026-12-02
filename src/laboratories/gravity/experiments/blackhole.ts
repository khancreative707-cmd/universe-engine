import { defineExperiment } from '../../../engine/simulation/types';
import { schwarzschildRadius, photonSphere, isco, shadowRadius, timeDilation, orbitalSpeedFraction, hawkingTemperature, tidal } from '../physics/blackhole';
import { M_SUN, AU, R_EARTH, C } from '../../../data/constants';
import { fmt, q } from '../../../utils/format';
import { V3, clamp } from '../../../engine/math/vec';

export const visualRs = (m: number) => 0.38 + 0.115 * Math.log10(m);
const length = (m: number) => (m > 0.01 * AU ? `${fmt(m / AU)} AU` : `${fmt(m / 1000, 4)} km`);
export const blackhole = defineExperiment<{ phase: number }>({
  id: 'black-hole', lab: 'gravity', name: 'Black Hole Explorer', blurb: 'Scale the event horizon with mass and see how strong gravity bends light.',
  params: [
    { key: 'mass', label: 'Black hole mass', type: 'range', unit: 'M☉', min: 3, max: 1e10, step: 1, log: true },
    { key: 'probe', label: 'Probe distance', type: 'range', unit: '× rₛ', min: 1.05, max: 14, step: 0.05 },
    { key: 'lens', label: 'Light bending', type: 'toggle', hint: 'Switch off to see the same scene with straight light rays.' },
    { key: 'disk', label: 'Accretion disk', type: 'toggle' }, { key: 'guides', label: 'Radius guides', type: 'toggle' },
  ],
  defaults: { mass: 10, probe: 6, lens: true, disk: true, guides: true },
  view: { target: [0, 0, 0], distance: 15.5, yaw: 0.25, pitch: 0.16, min: 4, max: 34 },
  clock: { dt: 0.02, rate: 1, unit: 's', format: (t) => `${t.toFixed(1)} s (animation)` },
  scaleNote: 'Educational visualisation, not a general-relativistic ray tracer. The on-screen horizon grows with log(mass) so every mass fits in view.',
  init: () => ({ phase: 0 }),
  step: (s, p, dt) => { s.phase += (dt * 3.2) / Math.pow(p.probe, 1.5); },
  measure: (_s, p) => {
    const M = p.mass * M_SUN, rs = schwarzschildRadius(M), r = p.probe * rs, v = orbitalSpeedFraction(p.probe);
    return [
      { label: 'Schwarzschild radius rₛ', value: length(rs), raw: rs, tone: 'good' },
      { label: 'Horizon diameter in Earth diameters', value: fmt(rs / R_EARTH), raw: rs / R_EARTH },
      { label: 'Photon sphere (1.5 rₛ)', value: length(photonSphere(M)) }, { label: 'Innermost stable orbit (3 rₛ)', value: length(isco(M)) },
      { label: 'Shadow radius (≈2.60 rₛ)', value: length(shadowRadius(M)) },
      { label: 'Probe distance', value: length(r) },
      { label: 'Probe clock rate (static observer)', value: q(timeDilation(p.probe), 's per far-away s', 4), raw: timeDilation(p.probe) },
      { label: 'Circular orbit speed at probe', value: p.probe >= 3 ? `${fmt(v)} c = ${fmt((v * C) / 1000, 4)} km/s` : 'No stable orbit inside 3 rₛ', raw: v, tone: p.probe < 3 ? 'warn' : undefined },
      { label: 'Tidal stretch at horizon (2 m body)', value: q(tidal(M, rs) / 9.80665, 'g'), raw: tidal(M, rs) },
      { label: 'Hawking temperature (theoretical)', value: q(hawkingTemperature(M), 'K') },
    ];
  },
  draw: (s, p, g) => {
    const R = visualRs(p.mass);
    g.sky = 'hole'; g.hole = { scale: R, disk: p.disk ? 1 : 0, lens: p.lens ? 1 : 0 }; g.bloom = 0.8;
    g.sun([0, 1, 0], [0.5, 0.5, 0.6]);
    if (p.guides) {
      for (const [k, name, col] of [[1, 'rₛ', [1, 0.45, 0.4]], [1.5, '1.5 rₛ', [1, 0.8, 0.45]], [3, '3 rₛ', [0.5, 0.85, 1]]] as [number, string, V3][]) {
        g.circle([0, 0, 0], R * k, col, 1.2, 0.75);
        const a = k === 1 ? Math.PI / 2 : k === 1.5 ? Math.PI * 0.97 : 0.1; g.label([Math.cos(a) * R * k, 0.02, Math.sin(a) * R * k], name, 'dim');
      }
    }
    const rr = R * p.probe, a = s.phase + 0.9, pos: V3 = [Math.cos(a) * rr, 0.12, Math.sin(a) * rr];
    g.sprite(pos, [0.35, 0.95, 1], 0.25, 1); g.pick('probe', pos, 0.5);
    g.label([pos[0], 0.6, pos[2]], `probe · clock ×${timeDilation(p.probe).toFixed(3)}`, 'measure');
    g.pick('hole', [0, 0, 0], R * 2.4);
    g.label([0, -R * 4.6, 0], `${fmt(p.mass)} M☉ · rₛ = ${length(schwarzschildRadius(p.mass * M_SUN))}`, 'name');
  },
  inspect: (id, _s, p) => {
    const M = p.mass * M_SUN, rs = schwarzschildRadius(M);
    if (id === 'probe') return { title: 'Probe', rows: [{ label: 'Distance', value: `${fmt(p.probe)} rₛ` }, { label: 'Clock rate', value: fmt(timeDilation(p.probe), 4) }, { label: 'Gravitational redshift z', value: fmt(1 / timeDilation(p.probe) - 1) }], note: 'The clock rate is for a probe held static at this radius; an orbiting clock runs slower still.' };
    return { title: 'Black hole', subtitle: 'Schwarzschild (non-rotating)', rows: [{ label: 'Mass', value: q(M, 'kg', 4) }, { label: 'rₛ', value: length(rs) }, { label: 'Mean density inside rₛ', value: q(M / ((4 / 3) * Math.PI * rs ** 3), 'kg/m³') }], note: p.mass < 100 ? 'Stellar-mass range.' : p.mass < 1e5 ? 'Intermediate-mass range.' : 'Supermassive range. Sagittarius A* is about 4 × 10⁶ M☉; M87* about 6.5 × 10⁹ M☉.' };
  },
  chart: (_s, p) => {
    const pts: [number, number][] = [];
    for (let x = 1.001; x <= 14; x += x < 2 ? 0.05 : 0.25) pts.push([x, timeDilation(x)]);
    return { title: 'Clock rate near the horizon', x: 'r / rₛ', y: 'dτ/dt', series: [{ name: '√(1 − rₛ/r)', pts }], marker: [clamp(p.probe, 1, 14), timeDilation(p.probe)] };
  },
  equations: [
    { title: 'Schwarzschild radius', tex: 'r_s=\\dfrac{2GM}{c^2}', vars: [['r_s', 'radius of the event horizon', 'm'], ['M', 'black hole mass', 'kg'], ['c', 'speed of light, 299 792 458', 'm/s']] },
    { title: 'Gravitational time dilation (static observer)', tex: '\\dfrac{d\\tau}{dt}=\\sqrt{1-\\dfrac{r_s}{r}}', vars: [['\\tau', 'time on the local clock', 's'], ['t', 'time far away', 's']] },
    { title: 'Light path used by the renderer', tex: '\\dfrac{d^2\\mathbf x}{d\\lambda^2}=-\\dfrac{3}{2}\\,r_s h^2\\dfrac{\\mathbf x}{r^5}', vars: [['h', 'conserved angular momentum of the ray', '—']] },
  ],
  assumptions: [
    'Non-rotating, uncharged black hole. Real astrophysical black holes spin.',
    'The picture integrates a simplified Schwarzschild light-path equation with large steps. It ignores the observer’s own redshift and motion, so it is not a validated GR ray-tracing result.',
    'The accretion disk is an artistic thin disk: colour, brightness, turbulence and the approximate Doppler beaming are illustrative, not radiative transfer.',
    'Radius guide circles are drawn at their coordinate radius and are not lensed.', 'Numbers in the measurement panel come from the exact textbook formulas.',
  ],
  learn: {
    observe: 'A dark shadow larger than the horizon, with the far side of the disk bent up and over it, and background stars distorted around the edge.',
    law: 'General relativity: mass curves spacetime, and light follows that curvature. The Schwarzschild solution describes the space outside a non-rotating mass.',
    variables: 'Mass sets every length: rₛ is about 2.95 km per solar mass. Distance in units of rₛ sets the time dilation.',
    why: 'Rays that pass within about 2.6 rₛ are captured, forming the shadow. Rays just outside loop around, showing parts of the disk that would be hidden in flat space.',
    world: 'The Event Horizon Telescope imaged the shadows of M87* (2019) and Sagittarius A* (2022). GPS clocks must correct for a far weaker version of the same time dilation.',
  },
  whatIfs: [
    { label: 'What if the mass doubled?', note: 'The horizon radius doubles exactly.', apply: (p) => ({ mass: Math.min(1e10, p.mass * 2) }) },
    { label: 'What if light travelled straight?', note: 'Isolates the effect of lensing.', apply: () => ({ lens: false }) },
    { label: 'What if the probe hovered at 1.1 rₛ?', note: 'Clocks crawl near the horizon.', apply: () => ({ probe: 1.1 }) },
    { label: 'What if it were as massive as Sagittarius A*?', note: '4 million solar masses.', apply: () => ({ mass: 4.0e6 }) },
  ],
  challenge: { title: 'A horizon one AU wide in radius', prompt: 'Find the mass whose Schwarzschild radius equals the Earth–Sun distance, within 2 %. Type an exact value in the number box if you like.',
    check: (_s, p) => { const x = schwarzschildRadius(p.mass * M_SUN) / AU; return { pass: Math.abs(x - 1) <= 0.02, status: `rₛ = ${fmt(x)} AU` }; } },
});
