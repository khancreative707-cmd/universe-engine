/** Round tick values covering [min, max]. */
export function ticks(min: number, max: number, count = 4) {
  const span = max - min;
  if (!(span > 0) || !Number.isFinite(span)) return [min];
  const raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), k = raw / mag;
  const step = (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : +v.toPrecision(12));
  return out;
}
export function extent(values: number[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (!(hi >= lo)) return [0, 1];
  const pad = hi - lo < Math.max(Math.abs(hi), 1e-300) * 1e-9 ? Math.abs(hi) * 0.1 || 1 : 0;
  return [lo - pad, hi + pad];
}
