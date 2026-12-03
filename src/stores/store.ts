import { createStore } from './createStore';
import type { Params, Measure, Chart, Inspect } from '../engine/simulation/types';

export type Page = 'explore' | 'lab' | 'labs' | 'experiments' | 'discoveries';
export interface Discovery { id: string; at: number }
export interface State {
  page: Page; expId: string; params: Params; baseline: Params | null; compareNote: string;
  playing: boolean; speed: number; simTime: number;
  selected: string | null; inspect: Inspect | null;
  measures: Measure[]; baseMeasures: Measure[] | null; chart: Chart | null;
  challenge: { pass: boolean; status: string } | null;
  leftOpen: boolean; rightOpen: boolean; tab: 'live' | 'science' | 'learn' | 'try';
  quality: 'auto' | 'high' | 'low';
  discoveries: Discovery[]; visited: string[]; toast: string | null; error: string | null; slow: boolean; booted: boolean; enhancing: boolean;
}
const KEY = 'universe-engine:v1';
function load(): { discoveries: Discovery[]; visited: string[]; quality: State['quality'] } {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (v && Array.isArray(v.discoveries) && Array.isArray(v.visited)) return { discoveries: v.discoveries, visited: v.visited, quality: v.quality ?? 'auto' };
  } catch { /* storage unavailable: start fresh */ }
  return { discoveries: [], visited: [], quality: 'auto' };
}
const narrow = typeof window !== 'undefined' && window.innerWidth < 980;
export const store = createStore<State>({
  page: 'explore', expId: 'universe', params: {}, baseline: null, compareNote: '',
  playing: true, speed: 1, simTime: 0, selected: null, inspect: null,
  measures: [], baseMeasures: null, chart: null, challenge: null,
  leftOpen: !narrow, rightOpen: !narrow, tab: 'live', toast: null, error: null, slow: false, booted: false, enhancing: false,
  ...load(),
});
let saved = '';
store.subscribe(() => {
  const s = store.get(), v = JSON.stringify({ discoveries: s.discoveries, visited: s.visited, quality: s.quality });
  if (v !== saved) { saved = v; try { globalThis.localStorage?.setItem(KEY, v); } catch { /* ignore */ } }
});
