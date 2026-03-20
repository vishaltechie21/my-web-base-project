/**
 * Splits repo root `.env` into folder-specific files:
 * - client/.env  → lines starting with VITE_ (Vite envDir = client/)
 * - Server/.env  → all other variable lines + comment lines (backend)
 *
 * Run from repo root: npm run env:sync
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rootEnv = path.join(root, '.env')
const clientEnv = path.join(root, 'client', '.env')
const serverEnv = path.join(root, 'Server', '.env')

if (!fs.existsSync(rootEnv)) {
  console.error('sync-env-from-root: root .env not found at', rootEnv)
  console.error('Create .env at repo root or copy from .env.example, then run again.')
  process.exit(1)
}

const raw = fs.readFileSync(rootEnv, 'utf8')
const lines = raw.split(/\r?\n/)

const viteLines = []
const serverLines = []

for (const line of lines) {
  const trimmed = line.trim()
  if (trimmed === '') continue
  if (trimmed.startsWith('#')) {
    serverLines.push(line)
    continue
  }
  if (/^\s*VITE_[A-Za-z0-9_]+=/.test(line)) {
    viteLines.push(line)
  } else {
    serverLines.push(line)
  }
}

const clientHeader =
  '# Auto-generated from repo root .env — VITE_* only. Regenerate: npm run env:sync\n'
const serverHeader =
  '# Auto-generated from repo root .env — backend (non-VITE) + comments. Regenerate: npm run env:sync\n'

fs.mkdirSync(path.dirname(clientEnv), { recursive: true })
fs.mkdirSync(path.dirname(serverEnv), { recursive: true })

fs.writeFileSync(clientEnv, clientHeader + viteLines.join('\n') + '\n', 'utf8')
fs.writeFileSync(serverEnv, serverHeader + serverLines.join('\n') + '\n', 'utf8')

console.log('Wrote', path.relative(root, clientEnv), `(${viteLines.length} VITE_ vars)`)
console.log('Wrote', path.relative(root, serverEnv), `(${serverLines.length} lines incl. comments)`)
