import { createRoot } from 'react-dom/client';
import { App } from './shell/app.tsx';
import { prefs } from './state.ts';

// Re-assigning runs the setters, which apply the stored preferences to the page.
// biome-ignore lint/correctness/noSelfAssign: the setters have side effects
prefs.showSql = prefs.showSql;
// biome-ignore lint/correctness/noSelfAssign: the setters have side effects
prefs.theme = prefs.theme;

createRoot(document.getElementById('app')!).render(<App />);
