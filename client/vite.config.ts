import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const clientRoot = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  // Load environment variables from repo root (parent of client/)
  const env = loadEnv(mode, path.resolve(clientRoot, '..'), 'VITE_')

  return {
    root: clientRoot,
    plugins: [
      tailwindcss(),
    ],
    build: {
      rollupOptions: {
        output: {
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