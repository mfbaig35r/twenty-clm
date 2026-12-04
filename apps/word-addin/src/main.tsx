import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './styles.css';

const mount = () => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

// Office.onReady resolves inside Word; in a plain browser it never does, so fall back after a moment for development.
if (typeof Office !== 'undefined' && Office.onReady) {
  let mounted = false;
  Office.onReady(() => { if (!mounted) { mounted = true; mount(); } });
  setTimeout(() => { if (!mounted) { mounted = true; mount(); } }, 1500);
} else {
  mount();
}
