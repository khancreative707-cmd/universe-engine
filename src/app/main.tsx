import { createRoot } from 'react-dom/client';
import { App } from './App';
import { runner } from '../engine/simulation/runner';
import { store } from '../stores/store';
import { ALL } from '../laboratories/registry';

const host = document.getElementById('root');
if (host) createRoot(host).render(<App />);

/** Read access to live state for the browser tests and for inspection from the developer console. */
Object.assign(window, { universeEngine: { runner, store, experiments: ALL } });
