import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const clientRoot = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  // VITE_* loaded from client/.env (see npm run env:sync from root .env)
  void loadEnv(mode, clientRoot, 'VITE_')

  return {
    root: clientRoot,
    envDir: clientRoot,
    plugins: [
      tailwindcss(),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (!id.includes('node_modules')) return undefined

            if (id.includes('react-router')) return 'vendor-router'
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react'
            if (id.includes('@supabase/supabase-js')) return 'vendor-supabase'
            if (id.includes('firebase')) return 'vendor-firebase'
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts'
            if (id.includes('framer-motion')) return 'vendor-motion'
            if (id.includes('lucide-react')) return 'vendor-icons'

            return 'vendor-misc'
          },
          // Ensure service worker is copied to root
          assetFileNames: (assetInfo) => {
            if (assetInfo.name === 'firebase-messaging-sw.js') {
              return 'firebase-messaging-sw.js'
            }
            return 'assets/[name]-[hash][extname]'
          }
        }
      }
    },
    server: {
      headers: {
        'Service-Worker-Allowed': '/'
      }
    }
  }
})