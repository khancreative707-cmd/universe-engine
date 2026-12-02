import type { Runner } from '../simulation/runner';
import { store } from '../../stores/store';

/** Mouse, touch and keyboard input for the 3D viewport. */
export function attachControls(canvas: HTMLCanvasElement, r: Runner) {
  const pointers = new Map<number, { x: number; y: number }>();
  let mode: 'rotate' | 'pan' | 'drag' | null = null, moved = 0, pinch = 0, mid = { x: 0, y: 0 };
  const local = (e: PointerEvent | WheelEvent) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const two = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const down = (e: PointerEvent) => {
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    const p = local(e); pointers.set(e.pointerId, p);
    if (pointers.size === 2) { r.endDrag(); mode = null; const t = two(); pinch = t.d; mid = t; moved = 99; return; }
    moved = 0;
    if (e.button === 2 || e.button === 1 || e.shiftKey) mode = 'pan';
    else mode = r.beginDrag(p.x, p.y) ? 'drag' : 'rotate';
  };
  const move = (e: PointerEvent) => {
    const p = local(e), prev = pointers.get(e.pointerId);
    if (!prev) { const hit = r.pickAt(p.x, p.y); canvas.style.cursor = hit ? (hit.draggable && r.main.exp.drag ? 'grab' : 'pointer') : 'default'; return; }
    pointers.set(e.pointerId, p);
    const dx = p.x - prev.x, dy = p.y - prev.y, h = canvas.clientHeight;
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const t = two();
      if (pinch > 0 && t.d > 0) r.camera.zoom(pinch / t.d);
      r.camera.pan((t.x - mid.x) / h, (t.y - mid.y) / h); pinch = t.d; mid = t; return;
    }
    if (mode === 'drag') { canvas.style.cursor = 'grabbing'; r.moveDrag(p.x, p.y); }
    else if (mode === 'pan') r.camera.pan(dx / h, dy / h);
    else if (mode === 'rotate' && moved > 3) r.camera.rotate((-dx / h) * 4.2, (dy / h) * 3.2);
  };
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size === 0) {
      if (mode === 'drag') r.endDrag();
      else if (mode && moved < 6 && e.type === 'pointerup') { const p = local(e); r.select(r.pickAt(p.x, p.y)?.id ?? null); }
      mode = null;
    }
  };
  const wheel = (e: WheelEvent) => { e.preventDefault(); r.camera.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012)); };
  const dbl = (e: MouseEvent) => { const b = canvas.getBoundingClientRect(), hit = r.pickAt(e.clientX - b.left, e.clientY - b.top); if (hit) r.focus(hit.id); else r.resetView(); };
  const key = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) return;
    const s = store.get();
    if (s.page !== 'explore' && s.page !== 'lab') return;
    const k = e.key;
    if (k === 'ArrowLeft') r.camera.rotate(-0.12, 0);
    else if (k === 'ArrowRight') r.camera.rotate(0.12, 0);
    else if (k === 'ArrowUp') r.camera.rotate(0, 0.08);
    else if (k === 'ArrowDown') r.camera.rotate(0, -0.08);
    else if (k === '+' || k === '=') r.camera.zoom(0.85);
    else if (k === '-') r.camera.zoom(1.18);
    else if (k === 'w') r.camera.pan(0, 0.05); else if (k === 's') r.camera.pan(0, -0.05);
    else if (k === 'a') r.camera.pan(0.05, 0); else if (k === 'd') r.camera.pan(-0.05, 0);
    else if (k === ' ' && t?.tagName !== 'BUTTON') { if (r.main.exp.clock) store.set({ playing: !s.playing }); }
    else if (k === 'r') r.reset(); else if (k === '.') r.stepOnce(); else if (k === 'f' && s.selected) r.focus(s.selected);
    else if (k === '0') r.resetView(); else if (k === 'Escape') r.select(null);
    else return;
    e.preventDefault();
  };
  const menu = (e: Event) => e.preventDefault();
  const lost = (e: Event) => { e.preventDefault(); store.set({ error: 'The graphics context was lost. Reload the page to restore the 3D view.' }); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('dblclick', dbl);
  canvas.addEventListener('contextmenu', menu); canvas.addEventListener('webglcontextlost', lost);
  window.addEventListener('keydown', key);
  return () => {
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('dblclick', dbl);
    canvas.removeEventListener('contextmenu', menu); canvas.removeEventListener('webglcontextlost', lost);
    window.removeEventListener('keydown', key);
  };
}
