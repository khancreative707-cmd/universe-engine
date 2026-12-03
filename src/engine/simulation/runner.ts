/** Owns the animation loop and connects physics instances, camera, renderer and UI state. */
import { Renderer } from '../renderer/renderer';
import { Scene } from '../renderer/scene';
import { OrbitCamera, project, raySphere, intersectPlane } from '../renderer/camera';
import { Transition } from '../transitions/tween';
import { Labels } from '../renderer/labels';
import { attachControls } from '../controls/input';
import { Instance } from './instance';
import { store, Page } from '../../stores/store';
import { experiment } from '../../laboratories/registry';
import type { Params } from './types';
import type { V3 } from '../math/vec';

export class Runner {
  renderer: Renderer; camera = new OrbitCamera(); main!: Instance; base: Instance | null = null;
  private transition = new Transition(); private labels: Labels; private raf = 0; private last = 0; private clock = 0;
  private booted = false; private enhancing = false; private bootAt = 0; private publishAt = 0; private frameAvg = 16; private ratio = 1; private ratioAt = 0; private detach: () => void;
  private lastVP: { scenes: Scene[] } = { scenes: [] };
  private dragging: string | null = null; private followId: string | null = null; fps = 60;

  constructor(private canvas: HTMLCanvasElement, labelHost: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.labels = new Labels(labelHost);
    this.detach = attachControls(canvas, this);
    this.ratio = 1; // start modest; adapt() raises it only if frames are cheap (capped lower on phones)
    this.mount('universe');
    this.camera.distance *= 2.2; this.camera.yaw -= 0.7;
    this.raf = requestAnimationFrame(this.frame);
  }
  dispose() { cancelAnimationFrame(this.raf); this.detach(); this.renderer.disposeDynamic(); this.labels.clear(); }

  /** Navigate to an experiment with a camera transition. Input stays live throughout. */
  open(id: string, params?: Params, page?: Page) {
    const p: Page = page ?? (id === 'universe' ? 'explore' : 'lab');
    store.set({ page: p });
    if (this.main && this.main.exp.id === id && !params) return;
    this.transition.start(() => this.mount(id, params));
  }
  private mount(id: string, override?: Params) {
    const exp = experiment(id);
    const params = { ...clone(exp.defaults), ...clone(override ?? {}) };
    this.main = new Instance(exp, params); this.base = null; this.followId = null; this.dragging = null;
    this.renderer.disposeDynamic();
    this.camera.set(typeof exp.view === 'function' ? exp.view(params) : exp.view);
    store.set((s) => ({
      expId: id, params, baseline: null, selected: null, inspect: null, speed: 1, playing: !exp.startPaused, simTime: 0, challenge: null, tab: 'live', baseMeasures: null, compareNote: '',
      visited: s.visited.includes(id) ? s.visited : [...s.visited, id],
    }));
    this.publish(true);
  }
  setParams(patch: Params) {
    const params = { ...this.main.params, ...patch };
    this.main.setParams(params);
    const view = this.main.exp.view;
    if (typeof view === 'function' && 'preset' in patch) this.camera.set(view(params));
    store.set({ params }); this.publish(true);
  }
  /** Freeze the current conditions as A; subsequent edits apply to B. Both restart together. */
  compare(patch?: Params, note = '') {
    const a = clone(this.main.params);
    this.base = new Instance(this.main.exp, a);
    this.main.reset();
    if (patch) this.setParams(patch);
    store.set({ baseline: a, compareNote: note, playing: !this.main.exp.startPaused, simTime: 0 }); this.publish(true);
  }
  endCompare() { this.base = null; store.set({ baseline: null, baseMeasures: null, compareNote: '' }); }
  reset() { this.main.reset(); this.base?.reset(); store.set({ simTime: 0 }); this.publish(true); }
  restoreDefaults() { const e = this.main.exp; this.endCompare(); this.main = new Instance(e, clone(e.defaults)); this.camera.set(typeof e.view === 'function' ? e.view(this.main.params) : e.view); store.set({ params: this.main.params, selected: null, inspect: null, challenge: null }); this.publish(true); }
  stepOnce() {
    if (!this.main.exp.clock) return;
    store.set({ playing: false });
    const span = Math.max(this.main.dt, (this.main.rate * store.get().speed) / 20);
    this.main.advance(span, 20000); this.base?.advance(span, 20000); this.publish(true);
  }
  action(id: string) {
    const a = this.main.exp.actions?.find((x) => x.id === id);
    if (!a) return;
    a.run(this.main.state, this.main.params, (p) => this.setParams(p));
    if (this.base) a.run(this.base.state, this.base.params, (p) => { this.base!.setParams({ ...this.base!.params, ...p }); });
    store.set({ playing: true }); this.publish(true);
  }
  select(id: string | null) { this.followId = null; store.set({ selected: id, ...(id ? { rightOpen: true, tab: 'live' as const } : {}) }); this.publish(true); }
  focus(id: string) {
    const pick = this.lastVP.scenes[this.lastVP.scenes.length - 1]?.picks.find((p) => p.id === id);
    if (!pick) return;
    this.followId = id;
    this.camera.goal.target = [...pick.pos] as V3;
    this.camera.goal.distance = Math.max(this.camera.min, Math.min(this.camera.goal.distance, pick.radius * 9));
  }
  resetView() { this.followId = null; const v = this.main.exp.view; this.camera.set(typeof v === 'function' ? v(this.main.params) : v); }

  // ------------------------------------------------------------ pointer picking
  private viewportAt(px: number, py: number) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.base) return { i: 0, x: px, y: py, w, h };
    if (w < h) { const i = py < h / 2 ? 0 : 1; return { i, x: px, y: py - i * (h / 2), w, h: h / 2 }; }
    const i = px < w / 2 ? 0 : 1; return { i, x: px - (i * w) / 2, y: py, w: w / 2, h };
  }
  private ray(px: number, py: number) {
    const v = this.viewportAt(px, py);
    return { v, ray: this.camera.ray((v.x / v.w) * 2 - 1, 1 - (v.y / v.h) * 2, v.w / v.h) };
  }
  pickAt(px: number, py: number) {
    const { v, ray } = this.ray(px, py), scene = this.lastVP.scenes[v.i];
    if (!scene) return null;
    const vp = this.camera.viewProj(v.w / v.h);
    let best: { id: string; draggable: boolean; t: number; view: number; pos: V3 } | null = null;
    for (const p of scene.picks) {
      let t = raySphere(ray, p.pos, p.radius);
      if (t === null) { // generous touch target for tiny objects
        const s = project(vp, p.pos, v.w, v.h);
        if (s && Math.hypot(s.x - v.x, s.y - v.y) < 16) t = s.w;
      }
      if (t !== null && (!best || t < best.t)) best = { id: p.id, draggable: p.draggable, t, view: v.i, pos: p.pos };
    }
    return best;
  }
  private dragPoint: V3 = [0, 0, 0];
  beginDrag(px: number, py: number) {
    const hit = this.pickAt(px, py);
    // In comparison mode only condition B (the last view) is editable.
    if (!hit || !hit.draggable || !this.main.exp.drag || (this.base && hit.view !== 1)) return false;
    this.dragging = hit.id; this.dragPoint = [...hit.pos] as V3;
    this.main.exp.drag.start?.(hit.id, this.main.state);
    store.set({ selected: hit.id });
    return true;
  }
  moveDrag(px: number, py: number) {
    const d = this.main.exp.drag;
    if (!this.dragging || !d) return;
    const { ray } = this.ray(px, py);
    const point = intersectPlane(ray, this.dragPoint, d.plane === 'xy' ? [0, 0, 1] : [0, 1, 0]);
    if (point) { d.move(this.dragging, point, this.main.state, this.main.params, (p) => this.setParams(p), this.main.time); d.start?.(this.dragging, this.main.state); this.publish(); }
  }
  endDrag() { if (this.dragging) { this.main.exp.drag?.end?.(this.main.state); this.dragging = null; this.publish(true); } }

  // ------------------------------------------------------------ loop
  private build(inst: Instance, scene: Scene) {
    const s = store.get();
    inst.exp.draw(inst.state, inst.params, scene, { time: this.clock, simTime: inst.time, selected: s.selected, compare: !!this.base });
    return scene;
  }
  private publish(force = false) {
    const now = performance.now();
    if (!force && now < this.publishAt) return;
    this.publishAt = now + 120;
    const m = this.main, s = store.get();
    const challenge = m.exp.challenge?.check(m.state, m.params, m.time) ?? null;
    const patch: Partial<ReturnType<typeof store.get>> = {
      measures: m.exp.measure(m.state, m.params, m.time),
      baseMeasures: this.base ? this.base.exp.measure(this.base.state, this.base.params, this.base.time) : null,
      chart: m.exp.chart?.(m.state, m.params) ?? null,
      inspect: s.selected ? m.exp.inspect?.(s.selected, m.state, m.params) ?? null : null,
      simTime: m.time, challenge, slow: m.slow,
    };
    const key = `challenge:${m.exp.id}`;
    if (challenge?.pass && !s.discoveries.some((d) => d.id === key)) {
      patch.discoveries = [...s.discoveries, { id: key, at: Date.now() }];
      patch.toast = `Challenge complete: ${m.exp.challenge!.title}`;
      setTimeout(() => store.set({ toast: null }), 4200);
    }
    store.set(patch);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    const rawMs = this.last ? now - this.last : 16;
    this.last = now;
    if (document.hidden) return;
    this.clock += dt;
    this.frameAvg += (Math.min(rawMs, 500) - this.frameAvg) * 0.05;
    this.fps = 1000 / this.frameAvg;
    try {
      const tr = this.transition.update(dt);
      const s = store.get(); // read after a transition may have mounted a new experiment
      if (s.playing && this.main.exp.clock) {
        const span = dt * this.main.rate * s.speed;
        this.main.advance(span);
        this.base?.advance(span);
      }
      const scenes = this.base ? [this.build(this.base, new Scene()), this.build(this.main, new Scene())] : [this.build(this.main, new Scene())];
      this.lastVP = { scenes };
      if (this.followId) { const p = scenes[scenes.length - 1].picks.find((x) => x.id === this.followId); if (p) this.camera.goal.target = [...p.pos] as V3; }
      this.camera.boost = tr.boost;
      this.camera.update(dt);
      this.adapt(now, s.quality, scenes[0]);
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      const drew = this.renderer.render(scenes.map((scene) => ({ scene, camera: this.camera })), this.clock, tr.warp);
      if (this.renderer.enhancing !== this.enhancing) { this.enhancing = this.renderer.enhancing; store.set({ enhancing: this.enhancing }); }
      if (drew && !this.booted) { this.booted = true; this.frameAvg = 16; this.bootAt = now; store.set({ booted: true }); }
      this.labels.update(scenes, this.camera, w, h, tr.warp);
      this.publish();
    } catch (e) {
      console.error(e);
      cancelAnimationFrame(this.raf);
      store.set({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  /** Adaptive quality: trade render resolution for frame rate. */
  private adapt(now: number, quality: string, scene: Scene) {
    const max = Math.min(window.devicePixelRatio || 1, 2);
    if (quality === 'high') this.ratio = max;
    else if (quality === 'low') this.ratio = 0.65;
    else if (now > this.ratioAt) {
      // React quickly during the first seconds so a weak GPU never sits at full resolution.
      this.ratioAt = now + (this.booted && now - this.bootAt < 8000 ? 500 : 1200);
      // Narrow screens (phones) render at high devicePixelRatio, so cap them lower:
      // a 2-3x render there costs far more and gains little visible sharpness.
      const cap = Math.min(max, window.innerWidth < 980 ? 1.4 : 1.75);
      const floor = 0.75; // never blur below this; 0.5 read as visibly soft on phones
      if (this.frameAvg > 60 && this.ratio > floor) this.ratio = Math.max(floor, this.ratio * 0.7);
      else if (this.frameAvg > 30 && this.ratio > floor) this.ratio = Math.max(floor, this.ratio * 0.82);
      else if (this.frameAvg < 18 && this.ratio < cap) this.ratio = Math.min(cap, this.ratio * 1.12);
    }
    const hole = scene.sky === 'hole';
    this.renderer.bloomEnabled = quality !== 'low';
    this.renderer.holeSteps = quality === 'low' ? 150 : quality === 'high' ? 420 : 280;
    const r = hole && quality === 'auto' ? Math.min(this.ratio, 1) : this.ratio;
    this.renderer.resize(this.canvas.clientWidth, this.canvas.clientHeight, r, quality === 'low' || hole ? 0 : this.ratio > 1.4 ? 2 : 4);
  }
}
export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
let current: Runner | null = null;
export const setRunner = (r: Runner | null) => { current = r; };
export const runner = () => current;
