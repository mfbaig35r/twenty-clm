import type { Settings } from '../types';

const KEY = 'twenty-clm-addin-settings';

/** Settings live in the task pane's own storage. The API key never leaves this machine except to the Twenty URL you entered. */
export const loadSettings = (): Settings => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Settings;
  } catch { /* storage may be unavailable */ }
  return { baseUrl: 'http://localhost:2020', apiKey: '' };
};

export const saveSettings = (settings: Settings): void => {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
};
