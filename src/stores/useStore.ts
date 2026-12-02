import { useRef, useSyncExternalStore } from 'react';
import { store, State } from './store';

/** Subscribe a component to one slice of the store. */
export function useStore<R>(selector: (s: State) => R): R {
  const last = useRef<{ s: State; v: R } | null>(null);
  return useSyncExternalStore(store.subscribe, () => {
    const s = store.get();
    if (!last.current || last.current.s !== s) last.current = { s, v: selector(s) };
    return last.current.v;
  });
}
