import mermaid from 'mermaid';

const STORAGE_KEY = 'mmd-theme';
const DEFAULT_THEME = 'dark';
let currentTheme = DEFAULT_THEME;
const listeners = new Set();

function mermaidConfigFor(theme) {
  return {
    startOnLoad: false,
    theme: theme === 'light' ? 'default' : 'dark',
    securityLevel: 'strict',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    flowchart: { useMaxWidth: false, htmlLabels: true },
    sequence: { useMaxWidth: false },
    gantt: { useMaxWidth: false },
    class: { useMaxWidth: false },
    state: { useMaxWidth: false },
    er: { useMaxWidth: false },
    pie: { useMaxWidth: false },
    mindmap: { useMaxWidth: false },
  };
}

function applyToBody(theme) {
  document.body.classList.toggle('theme-light', theme === 'light');
  document.body.classList.toggle('theme-dark', theme === 'dark');
}

export function getTheme() {
  return currentTheme;
}

export function setTheme(theme) {
  if (theme !== 'light' && theme !== 'dark') return;
  currentTheme = theme;
  try { localStorage.setItem(STORAGE_KEY, theme); } catch (_) { /* storage unavailable */ }
  mermaid.initialize(mermaidConfigFor(theme));
  applyToBody(theme);
  for (const fn of listeners) fn(theme);
}

export function toggleTheme() {
  setTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initTheme() {
  let stored = DEFAULT_THEME;
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark') stored = v;
  } catch (_) { /* storage unavailable */ }
  currentTheme = stored;
  mermaid.initialize(mermaidConfigFor(stored));
  applyToBody(stored);

  const btn = document.getElementById('theme-btn');
  if (btn) {
    const label = () => { btn.textContent = currentTheme === 'dark' ? 'Dark \u263D' : 'Light \u2600'; };
    label();
    btn.addEventListener('click', () => { toggleTheme(); label(); });
  }
}
