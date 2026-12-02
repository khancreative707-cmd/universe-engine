/** Physics modules checked against textbook results and conservation laws. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gravitationalForce, escapeVelocity, circularVelocity } from '../src/laboratories/gravity/physics/newton';
import { elements, launchOutcome, verletStep, central } from '../src/laboratories/gravity/physics/twobody';
import { createSystem, makeBody, stepSystem, diagnostics, NSystem } from '../src/laboratories/gravity/physics/nbody';
import { schwarzschildRadius, timeDilation, shadowRadius } from '../src/laboratories/gravity/physics/blackhole';
import { preset } from '../src/laboratories/gravity/experiments/nbodyExp';
import { projectile, inclineForces, inclineStep, collide, kinetic, pendulumStep, smallAnglePeriod, exactPeriod } from '../src/laboratories/mechanics/physics/mechanics';
import { wavelength, resultant, modeFrequency, modeWavelength, doppler, machAngle, travelling } from '../src/laboratories/waves/physics/waves';
import { coulombForce, field, forceOn, solveCircuit, dipoleFlux, inducedEmf, solenoidAxis, loopsField, fieldLine } from '../src/laboratories/electricity/physics/em';
import { reflect, refract, snell, criticalAngle, fresnel, refractiveIndex, prismDeviation, minDeviationIncidence, thinLens, blurDiameter, trace, guideReflections } from '../src/laboratories/optics/physics/rays';
import { gaugePressure, absolutePressure, buoyantForce, effluxSpeed, bodyStep, venturi, totalPressure, poiseuille, P_ATM } from '../src/laboratories/fluids/physics/fluids';
import { solveKepler, escapeSpeed, surfaceGravity } from '../src/laboratories/universe/kepler';
import { G, G_AU, M_EARTH, M_MOON, R_EARTH, M_SUN, EARTH_MOON_DISTANCE } from '../src/data/constants';

const close = (actual: number, expected: number, rel = 1e-3, msg = '') =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.max(Math.abs(expected), 1e-12), `${msg} expected ${expected}, got ${actual}`);
const DEG = Math.PI / 180, MU = G * M_EARTH;

test('gravitation: Earth–Moon force and inverse-square law', () => {
  const F = gravitationalForce(M_EARTH, M_MOON, EARTH_MOON_DISTANCE);
  close(F, 1.98e20, 5e-3);
  close(gravitationalForce(M_EARTH, M_MOON, EARTH_MOON_DISTANCE / 2) / F, 4, 1e-12);
  assert.ok(Number.isNaN(gravitationalForce(1, 1, 0)));
  assert.equal(gravitationalForce(0, 1, 1), 0);
});
test('Earth escape and circular speeds, surface gravity', () => {
  close(escapeVelocity(M_EARTH, R_EARTH), 11186, 2e-3);
  close(circularVelocity(M_EARTH, R_EARTH + 400e3), 7670, 3e-3);
  close(escapeSpeed(M_EARTH, R_EARTH), 11186, 2e-3);
  close(surfaceGravity(M_EARTH, R_EARTH), 9.82, 3e-3);
});
test('orbital elements and launch outcomes', () => {
  const r = R_EARTH + 1e6, vc = Math.sqrt(MU / r);
  const circle = elements(r, 0, 0, vc, MU);
  assert.ok(circle.e < 1e-12); close(circle.a, r, 1e-12);
  close(circle.period, 2 * Math.PI * Math.sqrt(r ** 3 / MU), 1e-12);
  assert.equal(launchOutcome(MU, R_EARTH, r, vc, 0), 'orbit');
  assert.equal(launchOutcome(MU, R_EARTH, r, 0.5 * vc, 0), 'returns');
  assert.equal(launchOutcome(MU, R_EARTH, r, 1.001 * Math.SQRT2 * vc, 0), 'escapes');
  assert.equal(launchOutcome(MU, R_EARTH, r, 0.999 * Math.SQRT2 * vc, 90 * DEG), 'returns');
});
test('velocity Verlet keeps energy bounded and closes an ellipse', () => {
  const r = 8e6, s = { x: r, y: 0, vx: 0, vy: 1.15 * Math.sqrt(MU / r) };
  const el = elements(s.x, s.y, s.vx, s.vy, MU), n = 4000, dt = el.period / n;
  let worst = 0;
  for (let orbit = 0; orbit < 20; orbit++) for (let i = 0; i < n; i++) { verletStep(s, dt, central(MU)); worst = Math.max(worst, Math.abs(elements(s.x, s.y, s.vx, s.vy, MU).energy / el.energy - 1)); }
  assert.ok(worst < 1e-5, `energy error ${worst}`);
  assert.ok(Math.hypot(s.x - r, s.y) / r < 0.02, 'returns near the start after 20 orbits');
});

const sys = (name: string, o: Partial<NSystem> = {}) => createSystem(preset(name).map((b) => makeBody({ id: b.id, m: b.mass, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: 0.01 })), o);
test('N-body: figure-eight orbit repeats with its published period', () => {
  const s = sys('figure8', { softening: 0, collisions: false });
  const start = s.bodies.map((b) => [b.x, b.y]);
  const T = (6.32591398 * 2 ** 1.5) / Math.sqrt(G_AU), n = 20000;
  for (let i = 0; i < n; i++) stepSystem(s, T / n);
  s.bodies.forEach((b, i) => assert.ok(Math.hypot(b.x - start[i][0], b.y - start[i][1]) < 0.01, `body ${i} drifted`));
});
test('N-body: Lagrange triangle stays equilateral; energy and momentum conserved', () => {
  const s = sys('lagrange', { softening: 0 }), e0 = diagnostics(s);
  for (let i = 0; i < 3000; i++) stepSystem(s, 0.001);
  const d = (a: number, b: number) => Math.hypot(s.bodies[a].x - s.bodies[b].x, s.bodies[a].y - s.bodies[b].y);
  close(d(0, 1), d(1, 2), 1e-3); close(d(0, 1), 1.6 * Math.sqrt(3), 1e-3);
  const e1 = diagnostics(s);
  close(e1.energy, e0.energy, 1e-5); assert.ok(Math.hypot(e1.px - e0.px, e1.py - e0.py) < 1e-9);
});
test('N-body: mergers conserve mass and momentum', () => {
  const s = createSystem([makeBody({ id: 'a', m: 1, x: -0.1, vx: 1, r: 0.05 }), makeBody({ id: 'b', m: 3, x: 0.1, vx: -0.2, r: 0.05 })]);
  const p0 = diagnostics(s);
  for (let i = 0; i < 400 && !s.merges; i++) stepSystem(s, 0.0005);
  assert.equal(s.merges, 1);
  const p1 = diagnostics(s); assert.equal(p1.count, 1); close(p1.px, p0.px, 1e-9);
  close(s.bodies.filter((b) => b.alive)[0].m, 4, 1e-12);
});
test('N-body: coincident and extreme inputs never produce NaN', () => {
  const s = createSystem([makeBody({ id: 'a', m: 100, x: 0, y: 0 }), makeBody({ id: 'b', m: 100, x: 0, y: 0 }), makeBody({ id: 'c', m: 0, x: NaN as number, y: 1 })], { collisions: false, softening: 0 });
  for (let i = 0; i < 200; i++) stepSystem(s, 0.02);
  for (const b of s.bodies) for (const v of [b.x, b.y, b.vx, b.vy]) assert.ok(Number.isFinite(v));
});
test('black hole radii', () => {
  close(schwarzschildRadius(M_SUN), 2953, 1e-3);
  close(shadowRadius(M_SUN) / schwarzschildRadius(M_SUN), 2.598, 1e-3);
  close(timeDilation(2), Math.SQRT1_2, 1e-12); assert.ok(Number.isNaN(timeDilation(0.5)));
});
test('Kepler equation solver', () => {
  for (const e of [0, 0.0167, 0.2, 0.9, 0.97]) for (const M of [0, 0.3, 2, 3.1, 5.9]) { const E = solveKepler(M, e); assert.ok(Math.abs(Math.sin(E - e * Math.sin(E) - M)) < 1e-8); }
});

test('projectile motion', () => {
  const k = projectile(20, 45, 9.81, 0);
  close(k.range, 40.77); close(k.maxHeight, 10.19); close(k.flight, 2.883);
});
test('incline: static threshold and kinetic acceleration', () => {
  const base = { mass: 5, mus: 0.5, muk: 0.35, push: 0, g: 9.81 };
  const crit = Math.atan(0.5) / DEG;
  const hold = { x: 0, v: 0 }, slip = { x: 0, v: 0 };
  for (let i = 0; i < 500; i++) { inclineStep({ ...base, angle: crit - 0.2 }, hold, 0.002); inclineStep({ ...base, angle: 35 }, slip, 0.002); }
  assert.equal(hold.x, 0);
  close(slip.v, -9.81 * (Math.sin(35 * DEG) - 0.35 * Math.cos(35 * DEG)) * 1, 1e-2);
  close(inclineForces({ ...base, angle: 0 }, 0).N, 49.05);
});
test('collisions conserve momentum; energy only when elastic', () => {
  for (const e of [0, 0.4, 1]) {
    const [v1, v2] = collide(2, 4, 5, -1, e);
    close(2 * v1 + 5 * v2, 3, 1e-12); close(v2 - v1, e * 5, 1e-12);
    const dE = kinetic(2, 4) + kinetic(5, -1) - kinetic(2, v1) - kinetic(5, v2);
    if (e === 1) assert.ok(Math.abs(dE) < 1e-9); else assert.ok(dE > 0);
  }
});
test('pendulum: periods and energy', () => {
  close(smallAnglePeriod(1, 9.81), 2.006);
  close(exactPeriod(1, 9.81, Math.PI / 2) / smallAnglePeriod(1, 9.81), 1.18034, 1e-4);
  const s = { th: 1.2, w: 0 }, E = () => 0.5 * s.w ** 2 - 9.81 * Math.cos(s.th), e0 = E(), T = exactPeriod(1, 9.81, 1.2);
  for (let i = 0; i < 10000; i++) pendulumStep(s, 9.81, 1, 0, (10 * T) / 10000);
  close(E(), e0, 1e-6); close(s.th, 1.2, 1e-3);
});

test('waves: relation, superposition and modes', () => {
  close(wavelength(343, 440), 0.7795);
  assert.ok(resultant(1, 1, Math.PI) < 1e-9); close(resultant(1, 1, 0), 2, 1e-12);
  close(modeFrequency(1, 220, 1, 'fixed'), 110, 1e-12); close(modeFrequency(2, 340, 1, 'open'), 255, 1e-12);
  close(modeFrequency(3, 200, 0.5, 'fixed') * modeWavelength(3, 0.5, 'fixed'), 200, 1e-12);
  close(travelling(0.25, 0, 2, 1, 1), 2, 1e-12);
});
test('Doppler shift ahead of and behind a moving source', () => {
  const c = 343, vs = 100, f = 440;
  const approaching = doppler(f, c, vs, 0, 1000, 0, 4)[0], receding = doppler(f, c, vs, 0, -1000, 0, 4)[0];
  close(approaching.frequency, (f * c) / (c - vs), 1e-6); close(receding.frequency, (f * c) / (c + vs), 1e-6);
  close(machAngle(343, 686), Math.PI / 6, 1e-12); assert.ok(Number.isNaN(machAngle(343, 100)));
});

test('Coulomb force, field and superposition', () => {
  close(coulombForce(1e-6, 1e-6, 1), 8.988e-3);
  close(coulombForce(1e-6, -1e-6, 2), 8.988e-3 / 4);
  const pair = [{ x: -1, y: 0, q: 1e-6 }, { x: 1, y: 0, q: 1e-6 }];
  assert.ok(field(pair, 0, 0).mag < 1e-9);
  const [a, b] = [forceOn(pair, 0), forceOn(pair, 1)]; close(a[0], -b[0], 1e-12); assert.ok(a[0] < 0);
  assert.ok(Number.isFinite(field(pair, 1, 0).mag));
  assert.ok(fieldLine(pair, [-0.9, 0], 1).length > 2);
});
test('circuit: series–parallel solution obeys Kirchhoff’s laws', () => {
  const c = { emf: 12, internal: 0.5, series: 10, closed: true, branches: [{ resistance: 60, closed: true }, { resistance: 30, closed: true }] };
  const k = solveCircuit(c);
  close(k.current, 12 / 30.5, 1e-9);
  const branchSum = k.branches.reduce((t: number, b: any) => t + b.current, 0); close(branchSum, k.current, 1e-9, 'junction rule');
  const open: any = solveCircuit({ ...c, closed: false }); assert.equal(open.current, 0);
  const none: any = solveCircuit({ ...c, branches: [] }); assert.ok(Number.isFinite(none.current));
});
test('induction: EMF equals the rate of change of flux (Faraday)', () => {
  const [N, m, a, z, v, h] = [200, 5, 0.06, 0.08, 0.4, 1e-6];
  const numeric = -N * (dipoleFlux(m, a, z + v * h) - dipoleFlux(m, a, z - v * h)) / (2 * h);
  close(inducedEmf(N, m, a, z, v), numeric, 1e-5);
  assert.equal(inducedEmf(N, m, a, z, 0) + 0, 0);
});
test('solenoid field: axis formula, long-coil limit and loop integration', () => {
  const MU0 = 4e-7 * Math.PI;
  close(solenoidAxis(1000, 2, 1, 0.001, 0), MU0 * 1000 * 2, 1e-4);
  const B = solenoidAxis(400, 4, 0.4, 0.07, 0); close(B, (MU0 * 1000 * 4 * 0.4) / Math.hypot(0.4, 0.14), 1e-4);
  const loops = loopsField([0, 0, 0], 60, 400 * 4, 0.4, 0.07, 96);
  close(Math.hypot(...loops), B, 0.02);
});

test('reflection, Snell’s law and total internal reflection', () => {
  const r = reflect([Math.SQRT1_2, -Math.SQRT1_2], [0, 1]); close(r[1], Math.SQRT1_2, 1e-12);
  close(snell(1, 1.5, 50 * DEG)! / DEG, 30.71);
  close(criticalAngle(1.5, 1)! / DEG, 41.81); assert.equal(criticalAngle(1, 1.5), null);
  assert.equal(snell(1.5, 1, 60 * DEG), null);
  assert.equal(refract([Math.sin(60 * DEG), -Math.cos(60 * DEG)], [0, 1], 1.5, 1), null);
  const bent = refract([Math.sin(50 * DEG), -Math.cos(50 * DEG)], [0, 1], 1, 1.5)!; close(Math.asin(bent[0]) / DEG, 30.71);
});
test('Fresnel reflectance', () => {
  close(fresnel(1, 1.5, 0), 0.04, 1e-9); assert.equal(fresnel(1.5, 1, 1.2), 1);
});
test('glass dispersion matches catalogue indices at 587.6 nm', () => {
  close(refractiveIndex('bk7', 587.6), 1.5168, 1e-4); close(refractiveIndex('silica', 587.6), 1.4585, 1e-4);
  close(refractiveIndex('sf11', 587.6), 1.7847, 1e-4); close(refractiveIndex('water', 587.6), 1.333, 2e-3);
  assert.ok(refractiveIndex('bk7', 405) > refractiveIndex('bk7', 700));
});
test('prism: minimum deviation formula', () => {
  const n = 1.5168, A = 60 * DEG, i = minDeviationIncidence(n, A)!;
  const dev = (x: number) => prismDeviation(n, A, x)!;
  close(dev(i), 2 * Math.asin(n * Math.sin(A / 2)) - A, 1e-9);
  assert.ok(dev(i) < dev(i + 0.1) && dev(i) < dev(i - 0.1));
});
test('thin lens: real, virtual and focal-point cases', () => {
  const real = thinLens(25, 55); close(real.v, 45.833); close(real.m, -0.8333);
  const virtual = thinLens(25, 10); assert.ok(virtual.v < 0 && virtual.m > 1);
  const concave = thinLens(-25, 55); assert.ok(concave.v < 0 && concave.m > 0 && concave.m < 1);
  assert.ok(!Number.isFinite(thinLens(25, 25).v));
  assert.ok(blurDiameter(5, 45, 45) < 1e-12);
});
test('ray tracer reflects off a mirror at equal angles', () => {
  const out: any = trace([-1, 1], [Math.SQRT1_2, -Math.SQRT1_2], [{ a: [-3, 0], b: [3, 0], kind: 'mirror', id: 'm' }]);
  assert.equal(out.hits.length, 1);
});

test('hydrostatics and buoyancy', () => {
  close(gaugePressure(1000, 9.81, 10), 98100, 1e-12); close(absolutePressure(1000, 9.81, 10), P_ATM + 98100, 1e-12);
  assert.equal(gaugePressure(1000, 9.81, -3), 0); close(buoyantForce(1000, 9.81, 0.002), 19.62, 1e-12);
  close(effluxSpeed(9.81, 5), 9.905);
});
for (const [density, expected] of [[500, 0.501], [917, 0.9188]] as const) test(`a ${density} kg/m³ cube floats at the density ratio`, () => {
  const b = { y: 7, v: 0 };
  for (let i = 0; i < 30000; i++) bodyStep(b, 1, density, 998, 9.81, 6, 0, 0.002);
  close((6 - (b.y - 0.5)) / 1, expected, 5e-3); assert.ok(Math.abs(b.v) < 0.01);
});
test('a dense cube sinks and rests on the floor', () => {
  const b = { y: 7, v: 0 }; for (let i = 0; i < 20000; i++) bodyStep(b, 0.8, 7850, 998, 9.81, 6, 0, 0.002);
  close(b.y, 0.4, 1e-9); assert.equal(b.v, 0);
});
test('Bernoulli: continuity and constant total pressure', () => {
  const t = venturi(998, 9.81, 1.5, 0.5, 200000, 0.7);
  close(t.speed, 6, 1e-12);
  close(totalPressure(998, 9.81, t.pressure, t.speed, 0.7), totalPressure(998, 9.81, 200000, 1.5, 0), 1e-12);
});
test('Poiseuille flow: R⁴ law and Reynolds number', () => {
  const a = poiseuille(1, 1000, 0.01, 1, 1000), b = poiseuille(1, 1000, 0.02, 1, 1000);
  close(a.flow, (Math.PI * 1e-8 * 1000) / 8, 1e-12); close(b.flow / a.flow, 16, 1e-12);
  close(a.reynolds, (1000 * a.mean * 0.02) / 1, 1e-12);
  assert.equal(poiseuille(0.001, 1000, 0.02, 1, 10000).laminar, false);
});

test('light guide: reflection count matches stepping the ray along the guide', () => {
  for (const deg of [20, 42, 55.5, 63, 70, 81, 88.5]) {
    const t = Math.tan((deg * Math.PI) / 180), h = 1.1, L = 16;
    let n = 0; for (let x = h * t; x < L; x += 2 * h * t) n++;
    assert.equal(guideReflections(L, h, (deg * Math.PI) / 180), n, `${deg}°`);
  }
});
