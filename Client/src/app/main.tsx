import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import { loadRuntimePublicConfig } from '@shared/config/runtimeConfig'
import { installApiActivityInterceptor } from '@shared/utils/apiActivityInterceptor'

// Install global API interceptor to track all mutations across all pages
installApiActivityInterceptor()

// Register service worker for Firebase messaging
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/'
    })
      .catch((error) => {
        console.error('❌ Service Worker registration failed:', error);
      });
  });
}

import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@core/http/queryClient'

async function bootstrap() {
  await loadRuntimePublicConfig()
  const { default: App } = await import('./App.tsx')

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  )
}

void bootstrap()
