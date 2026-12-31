/** The real routes, sign-in and permissions on the throwaway database. It does not start the real `server.ts`. */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../Server')
const { REST_PORT, DATA_PORT, API_PORT, TEST_DB_SECRET = '', TEST_JWT_SECRET = '' } = process.env

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const head = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ role: 'service_role' })}`
const databaseKey = `${head}.${crypto.createHmac('sha256', TEST_DB_SECRET).update(head).digest('base64url')}`

const OWN: Record<string, string> = {
  NODE_ENV: 'development',
  SUPABASE_URL: `http://127.0.0.1:${DATA_PORT}`,
  SUPABASE_SERVICE_ROLE_KEY: databaseKey,
  SUPABASE_ANON_KEY: databaseKey,
  JWT_SECRET: TEST_JWT_SECRET,
}
// An empty value keeps dotenv from filling in the real one, so nothing here can reach a live service.
for (const file of [path.join(server, '.env'), path.join(server, '../.env')]) {
  if (!fs.existsSync(file)) continue
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const name = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/.exec(line)?.[1]
    if (name) process.env[name] = ''
  }
}
Object.assign(process.env, OWN)

const cors = (request: http.IncomingMessage) => ({
  'access-control-allow-origin': request.headers.origin ?? '*',
  'access-control-allow-headers': request.headers['access-control-request-headers'] ?? '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS',
  'access-control-expose-headers': 'content-range',
  'access-control-allow-credentials': 'true',
})

// What Supabase does in front of PostgREST: the /rest/v1 address and the key.
http
  .createServer((request, response) => {
    if (request.method === 'OPTIONS') return void response.writeHead(204, cors(request)).end()
    if (!request.url?.startsWith('/rest/v1')) return void response.writeHead(404, cors(request)).end('{}')
    const upstream = http.request(
      { host: '127.0.0.1', port: REST_PORT, path: request.url.slice('/rest/v1'.length), method: request.method, headers: { ...request.headers, authorization: `Bearer ${databaseKey}` } },
      (answer) => {
        const headers = Object.fromEntries(Object.entries(answer.headers).filter(([name]) => !name.startsWith('access-control')))
        response.writeHead(answer.statusCode ?? 502, { ...headers, ...cors(request) })
        answer.pipe(response)
      }
    )
    upstream.on('error', (error) => response.writeHead(502).end(String(error)))
    request.pipe(upstream)
  })
  .listen(Number(DATA_PORT), '127.0.0.1')

const express = createRequire(path.join(server, 'package.json'))('express')
const app = express()
app.use((request: any, response: any, next: any) => {
  response.set(cors(request))
  if (request.method === 'OPTIONS') return response.sendStatus(204)
  next()
})
app.use(express.json({ limit: '50mb' }))

// The same addresses in the same order as server.ts. Routes that need outside services are left out.
const source = fs.readFileSync(path.join(server, 'server.ts'), 'utf8')
const files = Object.fromEntries([...source.matchAll(/import (\w+) from '\.\/src\/routes\/(\w+)\.js'/g)].map(([, name, file]) => [name, file]))
const OUTSIDE = /google|facebook|whatsapp|xAds|meta|housing|webhook|payment|callerdesk|ivrwale|tataTele|aiCalling|databaseStudio|migrationAdmin/i
for (const [, address, name] of source.matchAll(/^app\.use\('([^']+)', (\w+)\);/gm)) {
  const file = files[name]
  if (!file || OUTSIDE.test(file)) continue
  try {
    app.use(address, (await import(pathToFileURL(path.join(server, 'src/routes', `${file}.ts`)).href)).default)
  } catch (error) {
    console.log('Not mounted:', address, file, error instanceof Error ? error.message : error)
  }
}
app.use((_request: any, response: any) => response.status(404).json({ success: false, error: 'No such address in the test server' }))
app.use((error: any, _request: any, response: any, _next: any) => response.status(error.status ?? 500).json({ success: false, error: error.message }))
app.listen(Number(API_PORT), '127.0.0.1', () => console.log('ready'))
