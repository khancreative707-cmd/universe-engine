/** Classical mechanics models, SI units. */
export function projectile(v0: number, angleDeg: number, g: number, h0: number) {
  const th = (angleDeg * Math.PI) / 180, vx = v0 * Math.cos(th), vy = v0 * Math.sin(th);
  const flight = g > 0 ? (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g : Infinity;
  const apexT = Math.max(0, vy / g);
  return {
    vx, vy, flight, apexT, maxHeight: h0 + (vy > 0 ? (vy * vy) / (2 * g) : 0), range: vx * flight,
    at: (t: number) => ({ x: vx * t, y: h0 + vy * t - 0.5 * g * t * t, vx, vy: vy - g * t }),
  };
}
/** Block on an incline with an applied force along the slope (positive = up-slope). */
export interface Incline { mass: number; angle: number; mus: number; muk: number; push: number; g: number }
export function inclineForces(p: Incline, v: number) {
  const th = (p.angle * Math.PI) / 180, N = p.mass * p.g * Math.cos(th), along = p.push - p.mass * p.g * Math.sin(th);
  let friction: number, stuck = false;
  if (Math.abs(v) < 1e-9) {
    if (Math.abs(along) <= p.mus * N) { friction = -along; stuck = true; }
    else friction = -Math.sign(along) * Math.min(p.muk, p.mus) * N;
  } else friction = -Math.sign(v) * Math.min(p.muk, p.mus) * N;
  const net = stuck ? 0 : along + friction;
  return { N, along, friction, net, a: net / p.mass, stuck, weightAlong: p.mass * p.g * Math.sin(th), maxStatic: p.mus * N };
}
export function inclineStep(p: Incline, s: { x: number; v: number }, dt: number) {
  const f = inclineForces(p, s.v);
  let nv = s.v + f.a * dt;
  // Kinetic friction cannot reverse motion within a step: stop at zero and re-evaluate.
  if (s.v !== 0 && nv * s.v < 0) nv = 0;
  s.x += ((s.v + nv) / 2) * dt; s.v = nv;
}
/** 1-D collision with coefficient of restitution e (1 elastic, 0 perfectly inelastic). */
export function collide(m1: number, u1: number, m2: number, u2: number, e: number): [number, number] {
  const M = m1 + m2, p = m1 * u1 + m2 * u2;
  return [(p + m2 * e * (u2 - u1)) / M, (p + m1 * e * (u1 - u2)) / M];
}
export const kinetic = (m: number, v: number) => 0.5 * m * v * v;
/** Damped nonlinear pendulum, integrated with classical Runge–Kutta. */
export function pendulumStep(s: { th: number; w: number }, g: number, L: number, damping: number, dt: number) {
  const f = (th: number, w: number): [number, number] => [w, -(g / L) * Math.sin(th) - damping * w];
  const k1 = f(s.th, s.w), k2 = f(s.th + (k1[0] * dt) / 2, s.w + (k1[1] * dt) / 2), k3 = f(s.th + (k2[0] * dt) / 2, s.w + (k2[1] * dt) / 2), k4 = f(s.th + k3[0] * dt, s.w + k3[1] * dt);
  s.th += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); s.w += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
}
export const smallAnglePeriod = (L: number, g: number) => 2 * Math.PI * Math.sqrt(L / g);
/** Exact undamped period via the arithmetic–geometric mean: T = T0 / AGM(1, cos(θ0/2)). */
export function exactPeriod(L: number, g: number, theta0: number) {
  let a = 1, b = Math.abs(Math.cos(theta0 / 2));
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-14; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return smallAnglePeriod(L, g) / a;
}
