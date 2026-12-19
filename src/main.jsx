import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import RootRouter from './RootRouter.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Abaikan bila browser tidak mengizinkan Service Worker
    });
  });
}
