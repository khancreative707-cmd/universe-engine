const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** Human-readable number with engineering-safe fallbacks for huge/small/invalid values. */
export function fmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? '—' : x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) {
    let e = Math.floor(Math.log10(a));
    let m = x / Math.pow(10, e);
    if (Math.abs(Number(m.toFixed(digits - 1))) >= 10) { m /= 10; e += 1; }
    return `${m.toFixed(digits - 1).replace('-', '−')} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
  }
  const d = Math.max(0, digits - 1 - Math.floor(Math.log10(a)));
  const s = x.toFixed(Math.min(d, 6));
  return (a >= 10000 ? Number(s).toLocaleString('en-US') : s).replace('-', '−');
}
export const q = (x: number, unit: string, digits = 3) => `${fmt(x, digits)}${unit ? (unit === '°' || unit === '%' ? '' : ' ') + unit : ''}`;
