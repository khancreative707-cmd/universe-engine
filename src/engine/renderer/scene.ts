/**
 * Immediate-mode scene description. Experiments describe what is visible this
 * frame; the renderer draws it. Contains no WebGL calls, so physics and scene
 * mapping can be exercised in unit tests.
 */
import { V3, add, sub, scale, norm, len, cross } from '../math/vec';
import { M4, compose, segmentMatrix } from '../math/mat4';
import type { Geometry } from './geometry';

export const SURF = { plain: 0, rock: 1, earth: 2, gas: 3, star: 4, mars: 5, ice: 6, moon: 7, floor: 8, glass: 9, water: 10, ring: 11, flat: 12, vertex: 13, atmo: 14, brushed: 15, jupiter: 16, clouds: 17, mercury: 18, io: 19, hazy: 20, saturn: 21, iceGiant: 22 } as const;
export interface Material { color: V3; color2?: V3; emissive?: number; metal?: number; rough?: number; surface?: number; opacity?: number; seed?: number; additive?: boolean; rim?: V3; occ?: [number, number, number, number] }
export interface MeshItem { mesh: string; matrix: M4; mat: Material }
export interface InstanceItem { mesh: string; data: Float32Array; count: number; mat: Material }
export interface LabelItem { pos: V3; text: string; cls: string }
export interface PickItem { id: string; pos: V3; radius: number; draggable: boolean }
export interface LightItem { v: [number, number, number, number]; color: V3 }
export interface Opts { id?: string; rot?: V3; pick?: number; drag?: boolean }
export type Sky = 'space' | 'chamber' | 'hole';

export class Scene {
  meshes: MeshItem[] = [];
  instances: InstanceItem[] = [];
  dynamic = new Map<string, Geometry>();
  lines: number[] = [];
  glowLines: number[] = [];
  sprites: number[] = [];
  labels: LabelItem[] = [];
  picks: PickItem[] = [];
  lights: LightItem[] = [];
  ambientSky: V3 = [0.1, 0.13, 0.24];
  ambientGround: V3 = [0.012, 0.012, 0.025];
  sky: Sky = 'space';
  tint: V3 = [0.3, 0.5, 1];
  hole = { scale: 1, disk: 1, lens: 1 };
  bloom = 0.75;

  // ---------------- lights
  sun(dir: V3, color: V3) { this.lights.push({ v: [...norm(dir), 0], color }); }
  point(pos: V3, color: V3) { this.lights.push({ v: [...pos, 1], color }); }
  studio() { this.sky = 'chamber'; this.sun([0.45, 0.85, 0.35], [1.5, 1.45, 1.35]); this.sun([-0.7, 0.3, -0.5], [0.3, 0.45, 0.95]); this.ambientSky = [0.2, 0.25, 0.4]; this.ambientGround = [0.035, 0.035, 0.055]; }

  // ---------------- solids
  private pickable(pos: V3, radius: number, o?: Opts) { if (o?.id) this.picks.push({ id: o.id, pos, radius: o.pick ?? radius, draggable: !!o.drag }); }
  sphere(pos: V3, r: number, mat: Material, o?: Opts) { this.meshes.push({ mesh: r <= 0.24 && !o?.id ? 'sphereLo' : 'sphere', matrix: compose(pos, o?.rot ?? [0, 0, 0], [r, r, r]), mat }); this.pickable(pos, r, o); }
  box(pos: V3, size: V3, mat: Material, o?: Opts) { this.meshes.push({ mesh: 'box', matrix: compose(pos, o?.rot ?? [0, 0, 0], size), mat }); this.pickable(pos, Math.max(...size) * 0.6, o); }
  cylinder(a: V3, b: V3, r: number, mat: Material, o?: Opts) { this.meshes.push({ mesh: 'cylinder', matrix: segmentMatrix(a, b, r), mat }); this.pickable(scale(add(a, b), 0.5), r * 1.5, o); }
  cone(a: V3, b: V3, r: number, mat: Material) { this.meshes.push({ mesh: 'cone', matrix: segmentMatrix(a, b, r), mat }); }
  torus(pos: V3, R: number, mat: Material, rot: V3 = [0, 0, 0], thin = false) { this.meshes.push({ mesh: thin ? 'torusThin' : 'torus', matrix: compose(pos, rot, [R, R, R]), mat }); }
  ring(pos: V3, outer: number, mat: Material, rot: V3 = [0, 0, 0]) { this.meshes.push({ mesh: 'ring', matrix: compose(pos, rot, [outer, outer, outer]), mat }); }
  custom(key: string, geo: Geometry, mat: Material, matrix: M4 = compose([0, 0, 0], [0, 0, 0], [1, 1, 1])) { this.dynamic.set(key, geo); this.meshes.push({ mesh: 'dyn:' + key, matrix, mat }); }
  atmosphere(pos: V3, r: number, color: V3, strength = 1) { this.meshes.push({ mesh: 'sphere', matrix: compose(pos, [0, 0, 0], [r * 1.13, r * 1.13, r * 1.13]), mat: { color, surface: SURF.atmo, opacity: strength, additive: true } }); }

  // ---------------- lines & sprites
  line(a: V3, b: V3, color: V3, width = 1.5, alpha = 1, glow = false) { (glow ? this.glowLines : this.lines).push(a[0], a[1], a[2], b[0], b[1], b[2], color[0], color[1], color[2], alpha, width); }
  polyline(pts: V3[], color: V3, width = 1.5, alpha = 1, glow = false, fade = false) {
    for (let i = 1; i < pts.length; i++) this.line(pts[i - 1], pts[i], color, width, fade ? alpha * (i / pts.length) : alpha, glow);
  }
  dashed(a: V3, b: V3, color: V3, dash = 0.2, width = 1.2, alpha = 0.7) {
    const d = sub(b, a), L = len(d), n = Math.min(200, Math.max(1, Math.floor(L / dash)));
    for (let i = 0; i < n; i += 2) this.line(add(a, scale(d, i / n)), add(a, scale(d, Math.min(1, (i + 1) / n))), color, width, alpha);
  }
  circle(c: V3, r: number, color: V3, width = 1, alpha = 0.5, plane: 'xz' | 'xy' = 'xz', seg = 96, from = 0, to = Math.PI * 2) {
    let prev: V3 | null = null;
    for (let i = 0; i <= seg; i++) {
      const a = from + ((to - from) * i) / seg;
      const p: V3 = plane === 'xz' ? [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r] : [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]];
      if (prev) this.line(prev, p, color, width, alpha);
      prev = p;
    }
  }
  grid(half: number, step: number, y = 0, color: V3 = [0.2, 0.35, 0.65], alpha = 0.22) {
    const n = Math.round(half / step);
    for (let i = -n; i <= n; i++) {
      const k = i * step, a = alpha * (i % 5 === 0 ? 1.6 : 1);
      this.line([k, y, -half], [k, y, half], color, 1, a); this.line([-half, y, k], [half, y, k], color, 1, a);
    }
  }
  floor(y = 0, size = 30, color: V3 = [0.016, 0.021, 0.04], lineColor: V3 = [0.16, 0.36, 0.8]) {
    this.meshes.push({ mesh: 'plane', matrix: compose([0, y, 0], [0, 0, 0], [size, 1, size]), mat: { color, color2: lineColor, surface: SURF.floor, opacity: 0.98 } });
  }
  shadow(pos: V3, r: number, strength = 0.5) { this.meshes.push({ mesh: 'disc', matrix: compose(pos, [0, 0, 0], [r, r, r]), mat: { color: [0, 0, 0], surface: SURF.flat, opacity: strength * 0.7 } }); }
  arrow(from: V3, to: V3, color: V3, radius = 0.04, label?: string) {
    const d = sub(to, from), L = len(d);
    if (L < 1e-4) return;
    const dir = norm(d), head = Math.min(L * 0.45, radius * 7);
    const neck = sub(to, scale(dir, head));
    const mat: Material = { color, surface: SURF.flat, emissive: 0.45 };
    this.meshes.push({ mesh: 'cylinder', matrix: segmentMatrix(from, neck, radius), mat });
    this.meshes.push({ mesh: 'cone', matrix: segmentMatrix(neck, to, radius * 2.6), mat });
    if (label) this.label(add(to, scale(dir, radius * 4)), label, 'vec');
  }
  /** Billboard glow; size is the world-space radius. */
  sprite(p: V3, color: V3, size: number, alpha = 1) { this.sprites.push(p[0], p[1], p[2], color[0], color[1], color[2], alpha, size); }
  label(pos: V3, text: string, cls = '') { this.labels.push({ pos, text, cls }); }
  pick(id: string, pos: V3, radius: number, draggable = false) { this.picks.push({ id, pos, radius, draggable }); }
  /** Dimension line with end ticks and a centred label. */
  measureLine(a: V3, b: V3, text: string, color: V3 = [0.55, 0.85, 1], tick = 0.12) {
    this.line(a, b, color, 1.2, 0.85);
    const d = norm(sub(b, a)); let n = norm(cross(d, [0, 0, 1])); if (len(n) < 0.5) n = [0, 1, 0];
    for (const p of [a, b]) this.line(add(p, scale(n, tick)), sub(p, scale(n, tick)), color, 1.2, 0.85);
    this.label(scale(add(a, b), 0.5), text, 'measure');
  }
}
