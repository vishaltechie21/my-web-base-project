import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import App from './App.tsx'

// Register service worker for Firebase messaging
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js', {    
      scope: '/'
    })
      .then((registration) => {
        console.log('✅ Service Worker registered successfully:', registration);
        console.log('✅ Service Worker scope:', registration.scope);
        console.log('✅ Service Worker active:', registration.active);
      })
      .catch((error) => {
        console.error('❌ Service Worker registration failed:', error);
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
