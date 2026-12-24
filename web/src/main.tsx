import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { Rescue } from './App';
import { applyTheme, settings } from './core/settings';
import './index.css';

applyTheme(settings.get().theme);
// a held Enter must not press the button that takes the place of the one before
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.repeat) e.preventDefault();
});
createRoot(document.getElementById('root')!).render(<StrictMode><Rescue><App /></Rescue></StrictMode>);
