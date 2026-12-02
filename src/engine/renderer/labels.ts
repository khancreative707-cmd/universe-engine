/** HTML labels projected over the canvas; elements are pooled and updated imperatively. */
import type { Scene } from './scene';
import { OrbitCamera, project } from './camera';

export class Labels {
  private pool: HTMLDivElement[] = [];
  constructor(private host: HTMLElement) {}
  clear() { this.pool.forEach((e) => e.remove()); this.pool = []; }
  update(scenes: Scene[], camera: OrbitCamera, w: number, h: number, warp: number) {
    let n = 0;
    const stacked = scenes.length === 2 && w < h;
    const placed: { x: number; y: number; hw: number }[] = [];
    scenes.forEach((scene, i) => {
      const vw = scenes.length === 2 && !stacked ? w / 2 : w, vh = stacked ? h / 2 : h;
      const ox = stacked ? 0 : i * vw, oy = stacked ? i * vh : 0;
      const vp = camera.viewProj(vw / vh);
      for (const l of scene.labels) {
        const s = project(vp, l.pos, vw, vh);
        if (!s || s.x < 0 || s.x > vw || s.y < 0 || s.y > vh) continue;
        const x = s.x + ox, hw = l.text.length * 3.3 + 8;
        let y = s.y + oy;
        const clash = () => placed.some((p) => Math.abs(p.x - x) < p.hw + hw && Math.abs(p.y - y) < 17);
        // Nudge overlapping labels downward so values stay readable. Secondary labels move one line at most,
        // then hide, so they never drift away from the object they name.
        for (let k = 0; k < (l.cls === 'dim' ? 1 : 6) && clash(); k++) y += 17;
        if (l.cls === 'dim' && clash()) continue;
        placed.push({ x, y, hw });
        let el = this.pool[n];
        if (!el) { el = document.createElement('div'); this.host.appendChild(el); this.pool.push(el); }
        if (el.textContent !== l.text) el.textContent = l.text;
        const cls = 'scene-label ' + l.cls;
        if (el.className !== cls) el.className = cls;
        el.style.display = 'block';
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
        el.style.opacity = String(Math.max(0, 1 - warp * 2.5));
        n++;
      }
    });
    for (; n < this.pool.length; n++) this.pool[n].style.display = 'none';
  }
}
