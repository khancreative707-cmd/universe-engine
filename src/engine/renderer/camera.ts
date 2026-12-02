import { V3, add, sub, scale, norm, cross, clamp, dot } from '../math/vec';
import { M4, perspective, lookAt, multiply, transformPoint } from '../math/mat4';
export interface View { target: V3; distance: number; yaw: number; pitch: number; min?: number; max?: number }

/** Damped orbit camera: goals are set by input or transitions, the live values ease toward them. */
export class OrbitCamera {
  target: V3 = [0, 0, 0]; distance = 10; yaw = 0.5; pitch = 0.4;
  goal = { target: [0, 0, 0] as V3, distance: 10, yaw: 0.5, pitch: 0.4 };
  min = 1; max = 500; fov = 0.82; boost = 1;

  set(v: View, instant = false) {
    this.min = v.min ?? v.distance * 0.15; this.max = v.max ?? v.distance * 6;
    this.goal = { target: [...v.target] as V3, distance: v.distance, yaw: v.yaw, pitch: v.pitch };
    if (instant) { this.target = [...v.target] as V3; this.distance = v.distance; this.yaw = v.yaw; this.pitch = v.pitch; }
  }
  rotate(dx: number, dy: number) { this.goal.yaw += dx; this.goal.pitch = clamp(this.goal.pitch + dy, -1.5, 1.5); }
  zoom(factor: number) { this.goal.distance = clamp(this.goal.distance * factor, this.min, this.max); }
  /** Pan by a fraction of the viewport height. */
  pan(dx: number, dy: number) {
    const f = this.forward(), right = norm(cross(f, [0, 1, 0])), up = cross(right, f);
    const k = 2 * this.distance * Math.tan(this.fov / 2);
    this.goal.target = add(this.goal.target, add(scale(right, -dx * k), scale(up, dy * k)));
  }
  update(dt: number) {
    const k = 1 - Math.exp(-dt * 9);
    this.yaw += (this.goal.yaw - this.yaw) * k; this.pitch += (this.goal.pitch - this.pitch) * k;
    this.distance *= Math.pow(this.goal.distance / this.distance, k);
    this.target = add(this.target, scale(sub(this.goal.target, this.target), k));
  }
  /** Distance multiplier that keeps a landscape-framed scene visible in narrow viewports. */
  fit(aspect: number) { return aspect < 1.6 ? Math.min(2.7, Math.pow(1.6 / aspect, 0.9)) : 1; }
  eye(aspect = 2): V3 {
    const d = this.distance * this.boost * this.fit(aspect), c = Math.cos(this.pitch);
    return add(this.target, [d * c * Math.sin(this.yaw), d * Math.sin(this.pitch), d * c * Math.cos(this.yaw)]);
  }
  forward(): V3 { return norm(sub(this.target, this.eye())); }
  viewProj(aspect: number): M4 {
    const d = this.distance * this.boost * this.fit(aspect);
    return multiply(perspective(this.fov, aspect, Math.max(0.01, d * 0.01), d * 40 + 400), lookAt(this.eye(aspect), this.target, [0, 1, 0]));
  }
  /** World ray through normalised viewport coordinates (x, y in [-1, 1], y up). */
  ray(x: number, y: number, aspect: number) {
    const o = this.eye(aspect), f = norm(sub(this.target, o)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    const t = Math.tan(this.fov / 2);
    return { origin: o, dir: norm(add(f, add(scale(r, x * t * aspect), scale(u, y * t)))) };
  }
}
export function intersectPlane(ray: { origin: V3; dir: V3 }, point: V3, normal: V3): V3 | null {
  const d = dot(ray.dir, normal);
  if (Math.abs(d) < 1e-4) return null;
  const t = dot(sub(point, ray.origin), normal) / d;
  return t > 0 ? add(ray.origin, scale(ray.dir, t)) : null;
}
export function raySphere(ray: { origin: V3; dir: V3 }, c: V3, r: number): number | null {
  const oc = sub(c, ray.origin), t = dot(oc, ray.dir);
  if (t < 0) return null;
  const d2 = dot(oc, oc) - t * t;
  return d2 > r * r ? null : t;
}
/** Projects a world point to pixel coordinates inside a viewport, or null when behind the camera. */
export function project(vp: M4, p: V3, w: number, h: number) {
  const c = transformPoint(vp, p);
  if (c[3] <= 0.001) return null;
  return { x: ((c[0] / c[3]) * 0.5 + 0.5) * w, y: (0.5 - (c[1] / c[3]) * 0.5) * h, w: c[3] };
}
