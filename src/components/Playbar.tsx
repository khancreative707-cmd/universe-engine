import type { Experiment } from '../engine/simulation/types';
import { runner } from '../engine/simulation/runner';
import { useStore } from '../stores/useStore';
import { store } from '../stores/store';
import { Actions } from './Actions';
import { Icon } from './Icon';
import { fmt } from '../utils/format';

const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 10];
export function Playbar({ exp }: { exp: Experiment }) {
  const playing = useStore((s) => s.playing), speed = useStore((s) => s.speed), t = useStore((s) => s.simTime), slow = useStore((s) => s.slow), params = useStore((s) => s.params), comparing = useStore((s) => !!s.baseline);
  const clock = exp.clock;
  const time = clock ? (clock.format ? clock.format(t, params) : `${t < 1000 ? t.toFixed(2) : fmt(t, 4)} ${clock.unit}`) : '';
  return (
    <div className="playbar" role="toolbar" aria-label="Simulation controls">
      {clock ? (
        <>
          <button type="button" className="icon-btn" aria-label="Reset simulation" title="Reset (R)" onClick={() => runner()?.reset()}><Icon name="reset" /></button>
          <button type="button" className="icon-btn play" aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)" onClick={() => store.set({ playing: !playing })}><Icon name={playing ? 'pause' : 'play'} /></button>
          <button type="button" className="icon-btn" aria-label="Step forward" title="Step (.)" onClick={() => runner()?.stepOnce()}><Icon name="step" /></button>
          <label className="speed"><span className="sr-only">Simulation speed</span>
            <select value={speed} aria-label="Simulation speed" onChange={(e) => store.set({ speed: Number(e.target.value) })}>{SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}</select>
          </label>
          <output className="clock" aria-label="Simulation time">{time}{slow ? <em title="The simulation is running slower than requested to stay accurate"> · slowed</em> : null}</output>
        </>
      ) : <span className="static-note">Live model · results update as you change controls</span>}
      <span className="grow" />
      <Actions exp={exp} compact />
      {comparing && <button type="button" className="btn" onClick={() => runner()?.endCompare()}>End A/B</button>}
      <button type="button" className="icon-btn" aria-label="Restore default settings" title="Restore defaults" onClick={() => runner()?.restoreDefaults()}><Icon name="restore" /></button>
      <button type="button" className="icon-btn" aria-label="Reset camera view" title="Reset view (0)" onClick={() => runner()?.resetView()}><Icon name="view" /></button>
    </div>
  );
}
