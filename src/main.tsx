import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { registerServiceWorker } from './lib/pwa';
import './styles/globals.css';
registerServiceWorker();
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
