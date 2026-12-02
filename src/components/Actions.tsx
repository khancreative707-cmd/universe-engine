import type { Experiment } from '../engine/simulation/types';
import { runner } from '../engine/simulation/runner';
import { useStore } from '../stores/useStore';

/** Experiment-specific actions such as Launch. Re-rendered as the simulation publishes new measurements. */
export function Actions({ exp, compact }: { exp: Experiment; compact?: boolean }) {
  useStore((s) => s.measures);
  const r = runner();
  if (!exp.actions?.length || !r || r.main.exp.id !== exp.id) return null;
  return (
    <div className={compact ? 'actions compact' : 'actions'}>
      {exp.actions.map((a) => (
        <button key={a.id} type="button" className={a.primary ? 'btn primary' : 'btn'} data-action={a.id} disabled={a.enabled ? !a.enabled(r.main.state, r.main.params) : false} onClick={() => r.action(a.id)}>{a.label}</button>
      ))}
    </div>
  );
}
