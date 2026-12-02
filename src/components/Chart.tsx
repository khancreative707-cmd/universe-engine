import { useState } from 'react';
import type { Chart as Data } from '../engine/simulation/types';
import { ticks, extent } from './chartMath';
import { fmt } from '../utils/format';

/** Series colours in fixed order, validated for colour-vision deficiency on the panel surface. */
const COLORS = ['#1f9fc4', '#c97a1c', '#8b72ee', '#d2557a'];
const W = 320, H = 190, L = 50, R = 10, T = 8, B = 34;
export function Chart({ data }: { data: Data }) {
  const [hover, setHover] = useState<number | null>(null);
  const all = data.series.flatMap((s) => s.pts);
  if (!all.length) return null;
  const [x0, x1] = extent(all.map((p) => p[0]));
  const [y0, y1] = extent([...all.map((p) => p[1]), ...(data.marker ? [data.marker[1]] : [])]);
  const sx = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (v: number) => H - B - ((v - y0) / (y1 - y0 || 1)) * (H - T - B);
  const path = (pts: [number, number][]) => pts.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
  const nearest = (pts: [number, number][], x: number) => pts.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best), pts[0]);
  const readout = hover === null ? null : data.series.filter((s) => s.pts.length).map((s) => ({ name: s.name, p: nearest(s.pts, hover), color: COLORS[data.series.indexOf(s) % COLORS.length] }));
  return (
    <figure className="chart">
      <figcaption>{data.title}</figcaption>
      {data.series.length > 1 && <ul className="legend">{data.series.map((s, i) => <li key={s.name}><i style={{ background: COLORS[i % COLORS.length] }} />{s.name}</li>)}</ul>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.title}
        onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; setHover(x0 + (Math.min(W - R, Math.max(L, x)) - L) / (W - L - R) * (x1 - x0)); }}
        onPointerLeave={() => setHover(null)}>
        {ticks(y0, y1).map((v) => <g key={'y' + v}><line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="gridline" /><text x={L - 5} y={sy(v) + 3} textAnchor="end">{fmt(v)}</text></g>)}
        {ticks(x0, x1).map((v) => <g key={'x' + v}><line x1={sx(v)} x2={sx(v)} y1={H - B} y2={H - B + 3} className="axis" /><text x={sx(v)} y={H - B + 13} textAnchor="middle">{fmt(v)}</text></g>)}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="axis" />
        {data.series.map((s, i) => <path key={s.name} d={path(s.pts)} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" />)}
        {data.marker && Number.isFinite(data.marker[1]) && <circle cx={sx(data.marker[0])} cy={sy(data.marker[1])} r={4.5} className="marker" />}
        {readout && <g><line x1={sx(readout[0].p[0])} x2={sx(readout[0].p[0])} y1={T} y2={H - B} className="cross" />{readout.map((r) => <circle key={r.name} cx={sx(r.p[0])} cy={sy(r.p[1])} r={3.5} fill={r.color} className="dot" />)}</g>}
        <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" className="axis-title">{data.x}</text>
        <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className="axis-title">{data.y}</text>
      </svg>
      <p className="chart-readout" aria-live="off">{readout ? `${fmt(readout[0].p[0], 4)} → ${readout.map((r) => `${data.series.length > 1 ? r.name + ' ' : ''}${fmt(r.p[1], 4)}`).join(' · ')}` : 'Hover or touch the plot to read values.'}</p>
    </figure>
  );
}
