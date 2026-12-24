import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App, { Rescue } from './App';
import { startAccount } from './core/cloud/account';
import { applyTheme, settings } from './core/settings';
import { toast } from './ui/press';
import './index.css';

applyTheme(settings.get().theme);
// a held Enter must not press the button that takes the place of the one before
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.repeat) e.preventDefault();
});
createRoot(document.getElementById('root')!).render(<StrictMode><Rescue><App /></Rescue></StrictMode>);
// after the first screen is up: the app never waits for the account
setTimeout(() => void startAccount(toast));
