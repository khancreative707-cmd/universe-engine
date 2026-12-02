/** One running copy of an experiment: parameters, physical state and its own clock. Framework-free. */
import type { Experiment, Params } from './types';

export class Instance<S = any> {
  state: S; time = 0; private acc = 0; slow = false;
  constructor(public exp: Experiment<S>, public params: Params) { this.state = exp.init(params); }
  reset() { this.state = this.exp.init(this.params); this.time = 0; this.acc = 0; }
  setParams(next: Params) {
    const changed = this.exp.params.filter((s) => next[s.key] !== this.params[s.key]);
    this.params = next;
    if (changed.some((s) => s.reset)) this.reset();
    else if (changed.length) this.exp.update?.(this.state, next);
  }
  get dt() { const c = this.exp.clock!; return typeof c.dt === 'function' ? c.dt(this.params) : c.dt; }
  get rate() { const c = this.exp.clock!; return typeof c.rate === 'function' ? c.rate(this.params) : c.rate; }
  /** Advance by `span` simulated time units using fixed steps; excess work is dropped and flagged. */
  advance(span: number, maxSteps = 2500) {
    if (!this.exp.clock || !this.exp.step) return;
    const dt = this.dt;
    this.acc += span;
    let n = Math.floor(this.acc / dt + 1e-9);
    this.slow = n > maxSteps;
    if (this.slow) { n = maxSteps; this.acc = n * dt; }
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      this.exp.step(this.state, this.params, dt);
      this.time += dt; this.acc -= dt;
      if ((i & 63) === 63 && performance.now() - t0 > 12) { this.slow = true; this.acc = 0; break; }
    }
  }
}
