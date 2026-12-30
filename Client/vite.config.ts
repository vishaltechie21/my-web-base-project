import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'

export default defineConfig(({ mode }) => {
  // Load environment variables based on mode
  const env = loadEnv(mode, '.', 'VITE_')

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@app':      resolve(__dirname, 'src/app'),
        '@core':     resolve(__dirname, 'src/core'),
        '@shared':   resolve(__dirname, 'src/shared'),
        '@crm':      resolve(__dirname, 'src/modules/crm'),
        '@hrms':     resolve(__dirname, 'src/modules/hrms'),
        '@accounts': resolve(__dirname, 'src/modules/accounts'),
        '@hospital': resolve(__dirname, 'src/modules/hospital'),
        '@factory': resolve(__dirname, 'src/modules/factory'),
        '@admin':    resolve(__dirname, 'src/modules/admin'),
      },
    },
    optimizeDeps: {
      exclude: ['canvg', 'html2canvas', 'jspdf']
    },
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
      proxy: {
        '/api': {
          target: 'http://localhost:3002',
          changeOrigin: true,
          secure: false,
        },
      },
      headers: {
        'Service-Worker-Allowed': '/'
      }
    }
  }
})