import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// After a new version is published, an open tab asks for page files that no longer exist.
// Reload once to get the new version; the time stops a reload loop when the network is the problem.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('reloaded_for_update') || 0);
  if (Date.now() - last < 30000) return;
  event.preventDefault();
  sessionStorage.setItem('reloaded_for_update', String(Date.now()));
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
