/** UI intents shared by several components. */
import { runner, clone } from '../engine/simulation/runner';
import { store, Page } from '../stores/store';
import { syncPresets } from './params';
import type { Params } from '../engine/simulation/types';

export function change(patch: Params) {
  const r = runner();
  if (r) r.setParams(syncPresets(r.main.exp, r.main.params, patch));
}
export function openExperiment(id: string, params?: Params) {
  runner()?.open(id, params);
  if (window.innerWidth < 980) store.set({ leftOpen: false });
}
export function goTo(page: Page) {
  if (page === 'explore') openExperiment('universe');
  else { store.set({ page, playing: store.get().playing }); runner()?.select(null); }
}
export function compareWith(patch: Params, note: string) {
  const r = runner();
  if (!r) return;
  const full = syncPresets(r.main.exp, r.main.params, patch);
  r.compare(clone(full), note);
}
