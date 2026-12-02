/**
 * Headless checks of every experiment through the same contract the app uses:
 * it initialises, steps, measures and draws finite values at defaults, at every control limit and after every
 * "What if", and each challenge starts unsolved and can be solved with values the controls can produce.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL, LABS, experiment } from '../src/laboratories/registry';
import { Instance } from '../src/engine/simulation/instance';
import { Scene } from '../src/engine/renderer/scene';
import type { Experiment, Params } from '../src/engine/simulation/types';
import { syncPresets, selectPatch, tidy, differences } from '../src/components/params';
import { search } from '../src/pages/search';
import { elements } from '../src/laboratories/gravity/physics/twobody';
import { criticalAngle, snell, refractiveIndex, minDeviationIncidence } from '../src/laboratories/optics/physics/rays';

const clone = <T>(v: T): T => structuredClone(v);
const DEG = Math.PI / 180;

function numbersFinite(value: unknown, path: string, seen = new Set<unknown>()) {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`);
  else if (ArrayBuffer.isView(value)) (value as Float32Array).forEach((v, i) => assert.ok(Number.isFinite(v), `${path}[${i}] is ${v}`));
  else if (value && typeof value === 'object' && !seen.has(value)) { seen.add(value); for (const [k, v] of Object.entries(value)) numbersFinite(v, `${path}.${k}`, seen); }
  else if (value instanceof Map) for (const [k, v] of value) numbersFinite(v, `${path}.${String(k)}`, seen);
}
/** Run an instance through one cycle of everything the app calls. */
function exercise(i: Instance, what: string, steps = 120) {
  const e = i.exp;
  if (e.clock) for (let n = 0; n < steps; n++) e.step?.(i.state, i.params, i.dt), (i.time += i.dt);
  const rows = e.measure(i.state, i.params, i.time);
  assert.ok(rows.length > 0, `${what}: no measurements`);
  for (const m of rows) assert.doesNotMatch(`${m.label}: ${m.value}`, /NaN|undefined|Infinity|\[object/, `${what}: bad measurement`);
  const scene = new Scene();
  e.draw(i.state, i.params, scene, { time: 1.3, simTime: i.time, selected: null, compare: null });
  for (const key of ['lines', 'glowLines', 'sprites', 'meshes', 'instances', 'labels', 'picks'] as const) numbersFinite((scene as any)[key], `${what}: scene.${key}`);
  for (const l of scene.labels) assert.doesNotMatch(l.text, /NaN|undefined|\[object/, `${what}: label`);
  const chart = e.chart?.(i.state, i.params);
  if (chart) for (const s of chart.series) for (const p of s.pts) assert.ok(Number.isFinite(p[0]) && !Number.isNaN(p[1]), `${what}: chart ${s.name} ${p}`);
  for (const pick of scene.picks) { const info = e.inspect?.(pick.id, i.state, i.params); for (const r of info?.rows ?? []) assert.doesNotMatch(String(r.value), /NaN|undefined|\[object/, `${what}: inspect ${pick.id}`); }
  e.challenge?.check(i.state, i.params, i.time);
  const view = typeof e.view === 'function' ? e.view(i.params) : e.view;
  numbersFinite(view, `${what}: view`);
}

test('six laboratories with the required experiments are registered', () => {
  assert.deepEqual(LABS.map((l) => l.id), ['gravity', 'mechanics', 'waves', 'electricity', 'optics', 'fluids']);
  assert.deepEqual(LABS.map((l) => l.experiments.length), [6, 5, 5, 6, 5, 5]);
  assert.equal(new Set(ALL.map((e) => e.id)).size, ALL.length);
  assert.equal(experiment('no-such-id').id, 'universe');
});

for (const exp of ALL) {
  test(`${exp.id}: content is complete`, () => {
    assert.ok(exp.name && exp.blurb);
    assert.ok(exp.equations.length > 0 && exp.assumptions.length > 0);
    for (const k of ['observe', 'law', 'variables', 'why', 'world'] as const) assert.ok(exp.learn[k].length > 20, `learn.${k}`);
    if (exp.id !== 'universe') { assert.ok(exp.challenge, 'challenge'); assert.ok(exp.whatIfs.length >= 3, 'what-ifs'); }
    for (const spec of exp.params) assert.ok(spec.key in exp.defaults, `default for ${spec.key}`);
  });
  test(`${exp.id}: defaults, playback and reset are finite and deterministic`, () => {
    const i = new Instance(exp, clone(exp.defaults));
    for (const a of exp.actions ?? []) a.run(i.state, i.params, () => {});
    exercise(i, 'defaults', 600);
    const first = JSON.stringify(exp.measure(i.state, i.params, i.time));
    i.reset(); assert.equal(i.time, 0);
    for (const a of exp.actions ?? []) a.run(i.state, i.params, () => {});
    exercise(i, 'after reset', 600);
    assert.equal(JSON.stringify(exp.measure(i.state, i.params, i.time)), first);
  });
  test(`${exp.id}: every control limit and option stays finite`, () => {
    const variants: [string, Params][] = [];
    for (const spec of exp.params) {
      if (spec.type === 'range') for (const v of [spec.min!, spec.max!]) variants.push([`${spec.key}=${v}`, { ...clone(exp.defaults), [spec.key]: v }]);
      if (spec.type === 'toggle') variants.push([`${spec.key} flipped`, { ...clone(exp.defaults), [spec.key]: !exp.defaults[spec.key] }]);
      if (spec.type === 'select') for (const o of spec.options!) variants.push([`${spec.key}=${o.value}`, { ...clone(exp.defaults), ...selectPatch(spec, o.value) }]);
      if (spec.type === 'list') {
        const list = exp.defaults[spec.key] as any[];
        for (const end of ['min', 'max'] as const) variants.push([`${spec.key} fields ${end}`, { ...clone(exp.defaults), [spec.key]: list.map((x) => ({ ...x, ...Object.fromEntries((spec.fields ?? []).filter((f) => f.type !== 'toggle').map((f) => [f.key, f[end]])) })) }]);
        let full = clone(list); while (full.length < (spec.maxItems ?? 6) && spec.adders?.length) full = [...full, spec.adders[full.length % spec.adders.length].make({ ...exp.defaults, [spec.key]: full })];
        variants.push([`${spec.key} full`, { ...clone(exp.defaults), [spec.key]: full }]);
        variants.push([`${spec.key} minimum`, { ...clone(exp.defaults), [spec.key]: list.slice(0, spec.minItems ?? 0) }]);
      }
    }
    const ranges = exp.params.filter((s) => s.type === 'range');
    for (const end of ['min', 'max'] as const) variants.push([`all ${end}`, { ...clone(exp.defaults), ...Object.fromEntries(ranges.map((s) => [s.key, s[end]])) }]);
    for (const [name, params] of variants) {
      const fresh = new Instance(exp, clone(params));
      for (const a of exp.actions ?? []) a.run(fresh.state, fresh.params, () => {});
      exercise(fresh, name);
      // Changing a running simulation must also be safe.
      const live = new Instance(exp, clone(exp.defaults)); exercise(live, 'warm-up', 30); live.setParams(clone(params)); exercise(live, `live ${name}`, 30);
    }
  });
  if (exp.whatIfs.length) test(`${exp.id}: every What if changes the model safely`, () => {
    for (const w of exp.whatIfs) {
      // Some scenarios only differ from a non-default starting point.
      const patch = w.apply(clone(exp.defaults));
      assert.ok(Object.keys(patch).length > 0, w.label);
      for (const key of Object.keys(patch)) assert.ok(key in exp.defaults, `${w.label}: unknown parameter ${key}`);
      for (const spec of exp.params) if (spec.type === 'range' && spec.key in patch) assert.ok(patch[spec.key] >= spec.min! - 1e-9 && patch[spec.key] <= spec.max! + 1e-9, `${w.label}: ${spec.key}=${patch[spec.key]} outside control range`);
      const i = new Instance(exp, { ...clone(exp.defaults), ...patch });
      for (const a of exp.actions ?? []) a.run(i.state, i.params, () => {});
      exercise(i, w.label, 300);
    }
  });
}

/** Parameter changes expressed through the same rounding and limits as the on-screen controls. */
function controls(exp: Experiment, patch: Params): Params {
  const out: Params = { ...clone(exp.defaults) };
  for (const [key, value] of Object.entries(patch)) {
    const spec = exp.params.find((s) => s.key === key)!;
    if (spec.type === 'range') out[key] = tidy(value, spec);
    else if (spec.type === 'select') Object.assign(out, selectPatch(spec, value));
    else if (spec.type === 'list') out[key] = (value as any[]).map((item) => ({ ...item, ...Object.fromEntries((spec.fields ?? []).filter((f) => f.type !== 'toggle').map((f) => [f.key, tidy(item[f.key], f)])) }));
    else out[key] = value;
  }
  return out;
}
interface Solution { patch: (d: Params) => Params; launch?: boolean; seconds?: number }
const mu = 6.6743e-11 * 5.972e24;
const SOLUTIONS: Record<string, Solution> = {
  'gravity-explorer': { patch: () => ({ r: 192.2 }) },
  'solar-creator': { patch: (d) => ({ planets: [...d.planets, { ...d.planets[1], id: 'p9', name: 'Fourth', mass: 0.5, a: 2, vf: 1 }] }), seconds: 10.2 },
  nbody: { patch: (d) => ({ bodies: [...d.bodies, { id: 'x', name: 'Body D', mass: 0.001, x: -6, y: 0, vx: 0, vy: -Math.sqrt((4 * Math.PI ** 2 * 2) / 6) }] }), seconds: 10.1 },
  'escape-velocity': { patch: () => ({ speed: NaN }), launch: true },
  'orbital-mechanics': { patch: () => ({ speed: 1 }), seconds: 30000 },
  'black-hole': { patch: () => ({ mass: 50660000 }) },
  projectile: { patch: () => ({ target: 42.7 }), launch: true, seconds: 5 },
  'newton-laws': { patch: () => ({ force: 12, mass: 4, duration: 2 }), seconds: 3 },
  friction: { patch: () => ({ angle: 26.4, mus: 0.5 }), seconds: 1 },
  collisions: { patch: () => ({ m1: 3, m2: 3, u2: 0, e: 1 }), seconds: 6 },
  pendulum: { patch: () => ({ L: 0.95 }), seconds: 9 },
  'wave-explorer': { patch: () => ({ f: 2, lambda: 3 }) },
  'frequency-wavelength': { patch: () => ({ medium: 'air', f: 440 }) },
  interference: { patch: () => ({ phase: 0 }) },
  'standing-waves': { patch: () => ({ n: 1, v: 143, L: 0.65 }) },
  doppler: { patch: () => ({ vs: 114.5, oz: 0, ox: 150 }), seconds: 3 },
  'electric-charges': { patch: () => ({ charges: [{ id: 'q1', name: 'q1', q: 2, x: -1, y: 0 }, { id: 'q2', name: 'q2', q: 2, x: 1, y: 0 }, { id: 'q3', name: 'q3', q: -0.5, x: 0, y: 0 }] }) },
  'field-explorer': { patch: () => ({ preset: 'like', px: 0, py: 0 }) },
  'coulombs-law': { patch: () => ({ q1: 10, q2: 10, r: 0.948 }) },
  'simple-circuits': { patch: () => ({ series: 3.5 }) },
  induction: { patch: () => ({ N: 1000, freq: 2 }), seconds: 3 },
  electromagnet: { patch: () => ({ I: 8.43 }) },
  reflection: { patch: () => ({}) },
  refraction: { patch: () => ({ n1: 1, n2: 1.5, angle: Math.asin(1.5 * Math.sin(25 * DEG)) / DEG }) },
  prism: { patch: () => ({ source: 'mono', incidence: minDeviationIncidence(refractiveIndex('sf11', 550), 50 * DEG)! / DEG }) },
  lenses: { patch: () => ({}) },
  'total-internal-reflection': { patch: () => ({ angle: criticalAngle(1.5, 1)! / DEG + 0.25 }) },
  pressure: { patch: () => ({ depth: 10.35 }) },
  buoyancy: { patch: (d) => ({ objects: d.objects.map((o: any, k: number) => (k ? o : { ...o, density: 998 })) }), seconds: 40 },
  archimedes: { patch: () => ({ material: 'glass', lower: 30 }) },
  bernoulli: { patch: () => ({ v1: 2.44 }) },
  viscosity: { patch: () => ({ fluid: 'oil', R: 20, dp: 2674 }) },
};
/** Search a control for a passing value, as a user would by moving it. */
function sweep(exp: Experiment, base: Params, keys: string[]): Params | null {
  const specs = keys.map((k) => exp.params.find((s) => s.key === k)!);
  const values = (s: (typeof specs)[number]) => { const out: number[] = [], step = s.step ?? 0.01, n = Math.min(4000, Math.round((s.max! - s.min!) / step)); for (let i = 0; i <= n; i++) out.push(tidy(s.min! + ((s.max! - s.min!) * i) / n, s)); return out; };
  const walk = (k: number, p: Params): Params | null => {
    if (k === specs.length) { const i = new Instance(exp, p); return exp.challenge!.check(i.state, p, 0).pass ? p : null; }
    for (const v of values(specs[k])) { const hit = walk(k + 1, { ...p, [specs[k].key]: v }); if (hit) return hit; }
    return null;
  };
  return walk(0, base);
}

for (const exp of ALL.filter((e) => e.challenge)) {
  const solution = SOLUTIONS[exp.id];
  test(`${exp.id}: challenge starts unsolved`, () => {
    assert.ok(solution, 'a solution is defined');
    const i = new Instance(exp, clone(exp.defaults));
    assert.equal(exp.challenge!.check(i.state, i.params, 0).pass, false);
    if (!exp.startPaused && exp.clock) for (let n = 0; n < 3000; n++) { exp.step!(i.state, i.params, i.dt); i.time += i.dt; assert.equal(exp.challenge!.check(i.state, i.params, i.time).pass, false, `passes by itself at t=${i.time}`); }
  });
  test(`${exp.id}: challenge can be solved through the controls`, () => {
    let params: Params;
    if (exp.id === 'escape-velocity') {
      params = clone(exp.defaults);
      const probe = new Instance(exp, params), status = exp.challenge!.check(probe.state, params, 0).status, now = Number(status.match(/= ([\d.]+)/)![1]);
      params = controls(exp, { speed: (exp.defaults.speed * 1.005) / now });
    } else if (exp.id === 'reflection') params = sweep(exp, controls(exp, { ty: 2.5 }), ['tilt'])!;
    else if (exp.id === 'lenses') params = sweep(exp, clone(exp.defaults), ['u'])!;
    else params = controls(exp, solution.patch(exp.defaults));
    assert.ok(params, 'a control setting that passes exists');
    const i = new Instance(exp, clone(params));
    if (solution.launch) for (const a of exp.actions!) a.run(i.state, i.params, () => {});
    let result = exp.challenge!.check(i.state, i.params, i.time);
    if (exp.clock && !result.pass) {
      const end = solution.seconds ?? 20;
      for (let n = 0; n < 4_000_000 && i.time < end && !result.pass; n++) { exp.step!(i.state, i.params, i.dt); i.time += i.dt; if (n % 20 === 0) result = exp.challenge!.check(i.state, i.params, i.time); }
      result = result.pass ? result : exp.challenge!.check(i.state, i.params, i.time);
    }
    assert.equal(result.pass, true, result.status);
  });
}

test('orbital elements agree with the orbit experiment default', () => {
  const i = new Instance(experiment('orbital-mechanics'), experiment('orbital-mechanics').defaults), s = (i.state as any).s;
  assert.ok(Math.abs(elements(s.x, s.y, s.vx, s.vy, mu).e - 0.44) < 1e-3);
  assert.ok(Math.abs(snell(1, 1.5, 50 * DEG)! / DEG - 30.7) < 0.05);
});
test('typed values are clamped and rounded to the control’s step', () => {
  assert.equal(tidy(500, { min: 0, max: 10, step: 0.1 }), 10);
  assert.equal(tidy(-3, { min: 0, max: 10, step: 0.1 }), 0);
  assert.equal(tidy(1.23456, { min: 0, max: 10, step: 0.01 }), 1.23);
  assert.equal(tidy(0.0010019, { min: 0.00001, max: 20, step: 0.000001, log: true }), 0.001002);
});
test('editing a preset-driven value switches the preset to Custom', () => {
  const p = experiment('pressure');
  assert.deepEqual(syncPresets(p, p.defaults, { rho: 700 }), { rho: 700, fluid: 'custom' });
  assert.deepEqual(syncPresets(p, p.defaults, { depth: 4 }), { depth: 4 });
});
test('comparison lists exactly the parameters that differ', () => {
  const p = experiment('gravity-explorer');
  assert.deepEqual(differences(p, p.defaults, p.defaults), []);
  assert.equal(differences(p, p.defaults, { ...p.defaults, r: 100 }).length, 1);
});
test('experiment search matches names and ideas', () => {
  assert.ok(search(LABS, 'lens', 'all').some((r) => r.exp.id === 'lenses'));
  assert.ok(search(LABS, '', 'waves').every((r) => r.lab.id === 'waves'));
  assert.equal(search(LABS, 'zzzz', 'all').length, 0);
});

test('a draggable object is never shadowed by a fixed pick target with the same id', () => {
  for (const exp of ALL) {
    const selects = exp.params.filter((p) => p.type === 'select').flatMap((p) => (p.options ?? []).map((o) => selectPatch(p, o.value)));
    for (const patch of [{}, ...selects]) {
      const i = new Instance(exp, { ...clone(exp.defaults), ...patch });
      const scene = new Scene();
      exp.draw(i.state, i.params, scene, { time: 0, simTime: 0, selected: null, compare: false });
      for (const p of scene.picks.filter((x) => x.draggable)) assert.ok(!scene.picks.some((o) => o.id === p.id && !o.draggable), `${exp.id}: ${p.id}`);
    }
  }
});

test('what-if wording matches the physics it produces', () => {
  const apply = (id: string, text: string) => {
    const e = experiment(id), w = e.whatIfs.find((x) => x.label.includes(text))!;
    assert.ok(w, `${id}: ${text}`);
    return { ...clone(e.defaults), ...w.apply(clone(e.defaults)) } as Params;
  };
  const r = apply('refraction', 'denser side');
  const out = snell(r.n1, r.n2, r.angle * DEG);
  assert.ok(out !== null && out > r.angle * DEG, 'light leaving the denser medium refracts away from the normal');
  const b = apply('bernoulli', '30 % narrower');
  assert.ok(Math.abs(b.ratio / experiment('bernoulli').defaults.ratio - 0.7) < 1e-9);
});
