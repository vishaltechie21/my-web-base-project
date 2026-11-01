/**
 * HRMS Responsive Overflow Audit — Phase 4
 *
 * Usage:
 *   $env:HRMS_BASE_URL='http://localhost:5173'; $env:TEST_EMAIL='you@co.com'; $env:TEST_PASSWORD='secret'; npx ts-node scripts/responsive-audit.ts
 *
 * Dependencies: playwright
 * Install if missing: npm install -D playwright @playwright/test && npx playwright install chromium
 */

import { chromium, type Browser, type Page } from 'playwright'
import * as fs from 'fs'
import * as path from 'path'

const BASE_URL = process.env.HRMS_BASE_URL ?? 'http://localhost:5173'
const EMAIL    = process.env.TEST_EMAIL    ?? ''
const PASSWORD = process.env.TEST_PASSWORD ?? ''

if (!EMAIL || !PASSWORD) {
  console.error('ERROR: Set TEST_EMAIL and TEST_PASSWORD env vars before running.')
  process.exit(1)
}

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
]

const ROUTES: string[] = [
  '/hrms', '/hrms/employees', '/hrms/attendance', '/hrms/attendance/manual',
  '/hrms/attendance/today', '/hrms/shifts', '/hrms/leaves', '/hrms/leaves/policy',
  '/hrms/leaves/approvals', '/hrms/leaves/apply', '/hrms/leaves/balance',
  '/hrms/leaves/team', '/hrms/performance-management', '/hrms/documents',
  '/hrms/ManageDocuments', '/hrms/team-documents', '/hrms/tasks', '/hrms/appraisal',
  '/hrms/profile', '/hrms/onboarding', '/hrms/onboarding/create',
  '/hrms/onboarding/checklists', '/hrms/offboarding', '/hrms/offboarding/create',
  '/hrms/offboarding/checklists', '/hrms/offboarding/my', '/hrms/job-applications',
  '/hrms/recruitment/create-application', '/hrms/recruitment', '/hrms/payroll',
  '/hrms/my-salary', '/hrms/payroll/integration', '/hrms/biometric', '/hrms/department',
]

function slugify(route: string): string {
  return route.replace(/^\//, '').replace(/\//g, '--') || 'hrms-root'
}

interface AuditRow { route: string; width: number; overflow: boolean; offendingSelector: string }

async function getOverflowingElements(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const offenders: string[] = []
    for (const el of Array.from(document.querySelectorAll('*'))) {
      try {
        const rect = el.getBoundingClientRect()
        if (rect.right > vw + 1) {
          const id = (el as HTMLElement).id ? '#' + (el as HTMLElement).id : ''
          const cls = Array.from(el.classList).filter(c => !c.includes(':')).slice(0, 3).map(c => '.' + c).join('')
          offenders.push((el.tagName.toLowerCase() + (id || cls)).slice(0, 80))
          if (offenders.length >= 5) break
        }
      } catch { /* ignore */ }
    }
    return offenders
  })
}

async function login(page: Page): Promise<void> {
  await page.goto(BASE_URL + '/login', { waitUntil: 'networkidle' })
  await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 10000 })
  await page.fill('input[type="email"], input[name="email"]', EMAIL)
  await page.fill('input[type="password"], input[name="password"]', PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15000 })
  console.log('Logged in successfully')
}

async function main() {
  const screenshotsDir = path.resolve(process.cwd(), 'audit-screenshots')
  fs.mkdirSync(screenshotsDir, { recursive: true })
  const browser: Browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  const page    = await context.newPage()
  await page.setViewportSize({ width: 1280, height: 800 })
  await login(page)
  const results: AuditRow[] = []

  for (const route of ROUTES) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp)
      try {
        await page.goto(BASE_URL + route, { waitUntil: 'domcontentloaded', timeout: 20000 })
        await page.waitForTimeout(800)
      } catch { console.warn('Could not navigate to ' + route + ' at ' + vp.width + 'px'); continue }

      const scrollWidth: number = await page.evaluate(() => document.documentElement.scrollWidth)
      const innerWidth: number  = await page.evaluate(() => window.innerWidth)
      const hasOverflow         = scrollWidth > innerWidth + 1
      const offendingSelectors  = hasOverflow ? await getOverflowingElements(page) : []
      results.push({ route, width: vp.width, overflow: hasOverflow, offendingSelector: offendingSelectors.join(' | ') || '—' })

      const slug = slugify(route)
      const routeDir = path.join(screenshotsDir, slug)
      fs.mkdirSync(routeDir, { recursive: true })
      await page.screenshot({ path: path.join(routeDir, vp.width + '.webp'), type: 'webp', fullPage: true })
      console.log((hasOverflow ? 'FAIL' : 'PASS') + ' ' + route + ' @ ' + vp.width + 'px' + (hasOverflow ? ' -- ' + (offendingSelectors[0] ?? '?') : ''))
    }
  }

  await browser.close()
  console.log('\n--- OVERFLOW SUMMARY ---')
  console.log('Route'.padEnd(45) + ' Width  Overflow  Offending Selector')
  for (const r of results.filter(r => r.overflow)) {
    console.log(r.route.padEnd(45) + ' ' + String(r.width).padEnd(7) + ' YES       ' + r.offendingSelector)
  }
  const failCount = results.filter(r => r.overflow).length
  console.log('\nPASS: ' + (results.length - failCount) + '  FAIL: ' + failCount + '  TOTAL: ' + results.length)
  console.log('Screenshots saved to: ' + screenshotsDir)
  if (failCount > 0) process.exit(1)
}

main().catch(err => { console.error(err); process.exit(1) })
