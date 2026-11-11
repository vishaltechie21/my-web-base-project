import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import '@fortawesome/fontawesome-free/css/all.min.css'
import { loadRuntimePublicConfig } from '@shared/config/runtimeConfig'
import { installApiActivityInterceptor } from '@shared/utils/apiActivityInterceptor'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '@core/http/queryClient'

installApiActivityInterceptor()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { scope: '/' })
      .catch((error) => console.error('❌ Service Worker registration failed:', error))
  })
}

const CONFIG_TIMEOUT_MS = 8000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      console.warn(`Runtime config did not finish in ${ms}ms, continuing with build-time values`)
      resolve(undefined)
    }, ms)
    promise
      .then((value) => resolve(value))
      .catch((error) => {
        console.error('Runtime config failed:', error)
        resolve(undefined)
      })
      .finally(() => clearTimeout(timer))
  })
}

async function bootstrap() {
  const rootEl = document.getElementById('root')!

  try {
    await withTimeout(loadRuntimePublicConfig(), CONFIG_TIMEOUT_MS)

    const { default: App } = await import('./App.tsx')

    createRoot(rootEl).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </StrictMode>,
    )
  } catch (error) {
    console.error('App failed to start:', error)
    rootEl.innerHTML =
      '<div style="padding:24px;font-family:sans-serif;text-align:center;margin-top:40px;"><h2>App failed to load</h2><p>Please refresh the page or try again later.</p></div>'
  }
}

void bootstrap()