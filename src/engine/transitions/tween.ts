export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Two-phase scene transition: warp out, swap content at the midpoint, warp in. */
export class Transition {
  private t = 1; private swap: (() => void) | null = null; private duration = 1.1;
  start(swap: () => void) { this.swap?.(); this.swap = swap; this.t = this.t < 0.5 ? this.t : 0; }
  /** Returns the warp amount (0 = none) and a camera distance multiplier. */
  update(dt: number) {
    if (this.t >= 1) return { warp: 0, boost: 1 };
    this.t = Math.min(1, this.t + dt / this.duration);
    if (this.t >= 0.45 && this.swap) { const f = this.swap; this.swap = null; f(); }
    if (this.t < 0.45) { const k = ease(this.t / 0.45); return { warp: k, boost: 1 + k * 1.4 }; }
    const k = 1 - ease((this.t - 0.45) / 0.55);
    return { warp: k, boost: 1 + k * 0.9 };
  }
}
