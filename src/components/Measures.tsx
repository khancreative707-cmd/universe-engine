import type { Measure } from '../engine/simulation/types';
export function Measures({ rows }: { rows: Measure[] }) {
  return (
    <dl className="measures">
      {rows.map((m, i) => (
        <div key={m.label + i} className={m.tone ? `tone-${m.tone}` : undefined}>
          <dt>{m.label}</dt><dd>{m.tone === 'bad' || m.tone === 'warn' ? <span aria-hidden="true">⚠ </span> : null}{m.value}</dd>
        </div>
      ))}
    </dl>
  );
}
