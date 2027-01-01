/**
 * One picture per failed case, in test-results/pictures: what was sent and answered, above the screen of the
 * app that shows the entry. `PICTURES=1 npm run test:entries` calls it while the test server is still running.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ids, sessionOf, type Result } from './client.mts'

const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results')
const { results } = JSON.parse(fs.readFileSync(path.join(folder, 'entries.json'), 'utf8')) as { results: Result[] }
const pictures = path.join(folder, 'pictures')
fs.rmSync(pictures, { recursive: true, force: true })
fs.mkdirSync(pictures, { recursive: true })

/** The page of the app where an entry is made or listed, and the tab on it. A new kind of entry needs a line here. */
const PAGES: Record<string, string> = {
  'hrms Staff': '/hrms/employees', 'hrms Department': '/hrms/department', 'hrms Shift': '/hrms/shifts', 'hrms Working days': '/hrms/shifts|Working Days',
  'hrms Holiday': '/hrms/leaves/holidays', 'hrms Leave type': '/hrms/leaves/types', 'hrms Leave': '/hrms/leaves/team', 'hrms Asset': '/hrms/assets/list',
  'hrms Attendance': `/hrms/attendance/employee/${ids.worker}`, 'hrms Attendance correction': '/hrms/me/requests',
  'factory Settings': '/factory/settings', 'factory Material': '/factory/materials', 'factory Purchase order': '/factory/purchase-orders',
  'factory Goods receipt': '/factory/goods-receipts', 'factory Material issue': '/factory/material-issues', 'factory Product': '/factory/products',
  'factory Customer order': '/factory/customer-orders', 'factory Work order': '/factory/work-orders', 'factory Worker': '/factory/workers',
  'factory Production': '/factory/production', 'factory Job work': '/factory/job-work', 'factory Wages': '/factory/wages', 'factory Dispatch': '/factory/dispatches',
  'factory Sales return': '/factory/sales-returns', 'factory Bill': '/factory/reports', 'factory Reports': '/factory/stock',
  'hospital Patient': '/hospital/patients', 'hospital Appointment': '/hospital/appointments', 'hospital Bill': '/hospital/billing/invoices',
  'hospital Payment': '/hospital/billing/invoices/:id', 'hospital Refund': '/hospital/billing/invoices/:id', 'hospital Ward': '/hospital/ipd/wards',
  'hospital Bed': '/hospital/ipd/beds', 'hospital Admission': '/hospital/ipd/admissions', 'hospital Discharge': '/hospital/ipd/admissions/:id',
  'hospital Medicine': '/hospital/pharmacy/items', 'hospital Medicine stock': '/hospital/pharmacy/items', 'hospital Dispense': '/hospital/pharmacy/movements',
  'hospital Lab test': '/hospital/lab/tests', 'hospital Lab order': '/hospital/lab/orders',
}
const HOME: Record<string, string> = { hrms: '/hrms', factory: '/factory/dashboard', hospital: '/hospital/dashboard', crm: '/deals' }

const app = `http://127.0.0.1:${process.env.UI_PORT}`
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch()

const sessions = { owner: JSON.stringify(await sessionOf('owner')), otherCompany: JSON.stringify(await sessionOf('otherCompany')) }

/** A browser of its own for each picture: pages that share one overwrite each other's sign-in. */
async function signIn(who: keyof typeof sessions) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 680 }, deviceScaleFactor: 1.5, locale: 'en-IN', timezoneId: 'Asia/Kolkata' })
  await context.addInitScript((session: string) => localStorage.setItem('user_session', session), sessions[who])
  // Nothing leaves this machine.
  await context.route('**/*', (route: any) => (/^(data|blob):|^https?:\/\/127\.0\.0\.1/.test(route.request().url()) ? route.continue() : route.abort()))
  return context
}

const RECORD = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/
const dateOf = ({ input, actual }: Result) => {
  const found = /"(?:end_date|date|due_date)":"(\d{4}-\d\d-\d\d)/.exec(input + actual)?.[1] ?? /\b(\d{4}-\d\d-\d\d)$/.exec(input)?.[1]
  return found && !Number.isNaN(Date.parse(found)) ? new Date(found) : null
}
const shown = (date: Date, locale: string, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, { timeZone: 'UTC', ...options })

/** Words of the entry that may be seen on the page, the most telling first. */
function wordsOf(result: Result): string[] {
  const value = (text: string, name: string) => new RegExp(`"(?:${name})":"([^"]+)"`).exec(text)?.[1]
  const paid = /paid (\d+)/.exec(result.actual)?.[1]
  const date = dateOf(result)
  return [
    paid && `₹${paid}`, value(result.input, 'email'), value(result.actual, '\\w+_no|asset_tag|code|uhid'),
    ...['shift_name', 'plan_name', 'name', 'full_name', 'bed_number'].map((name) => value(result.input, name)),
    date && shown(date, 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), date && shown(date, 'en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
  ].filter((word): word is string => Boolean(word))
}

const escape = (text: string) => text.replace(/[&<>]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign]!)

/** The long ids say nothing to a reader. */
const withoutIds = (input: string) => input.replace(new RegExp(`"\\w+":"${RECORD.source}",?`, 'g'), '').replace(new RegExp(`/${RECORD.source}`, 'g'), '').replace(/,\}/g, '}')

async function take(result: Result) {
  const isTheirs = result.input.includes(ids.companyB) || result.input.includes(ids.workerOfB)
  const [wanted, tab] = (PAGES[`${result.module} ${result.area}`] ?? HOME[result.module]).split('|')
  const record = RECORD.exec(result.input.split(' {')[0])?.[0]
  const address = (record ? wanted.replace(':id', record) : wanted.replace('/:id', '')).replace(ids.worker, isTheirs ? ids.workerOfB : ids.worker)
  const context = await signIn(isTheirs ? 'otherCompany' : 'owner')
  const page = await context.newPage()
  const isSaved = /^2/.test(result.actual)
  const settle = async () => {
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await page.waitForTimeout(400)
  }
  try {
    // The first page after a sign-in can send the visitor to the dashboard before the permissions are known.
    for (let attempt = 0; attempt < 4 && (attempt === 0 || new URL(page.url()).pathname !== address); attempt += 1) {
      await page.goto(app + address)
      await settle()
    }
    if (new URL(page.url()).pathname !== address) throw new Error(`The app opened ${page.url()} and not ${address}`)
    if (tab) await page.getByRole('button', { name: tab }).or(page.getByRole('tab', { name: tab })).first().click()
    // A list that shows one month or one year is turned to that of the entry.
    const date = isSaved ? dateOf(result) : null
    for (const period of date ? [shown(date, 'en-US', { month: 'long', year: 'numeric' }), String(date.getUTCFullYear())] : []) {
      const list = page.locator('select').filter({ has: page.locator('option', { hasText: new RegExp(`^${period}$`) }) }).first()
      if (await list.count()) await list.selectOption({ label: period })
    }
    if (tab || date) await settle()
    const marked = await page.evaluate((words: string[]) => {
      for (const word of words.map((word) => word.replace(/,/g, ''))) {
        const hits = [...document.querySelectorAll<HTMLElement>('body *')].filter((node) => !node.closest('nav, aside, select') && node.offsetParent && node.textContent!.replace(/,/g, '').includes(word) && ![...node.children].some((child) => child.textContent!.replace(/,/g, '').includes(word)))
        const rows = new Set(hits.map((hit) => hit.closest<HTMLElement>('tr, li, article') ?? hit.parentElement!))
        if (rows.size === 0) continue
        for (const row of [...rows].slice(0, 3)) Object.assign(row.style, { outline: '3px solid #dc2626', outlineOffset: '-2px' })
        ;[...rows][0].scrollIntoView({ block: 'center' })
        return true
      }
      return false
    }, isSaved ? wordsOf(result) : [])
    const screen = (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')
    const card = await context.newPage()
    const line = (name: string, text: string, red = false) => `<dt>${name}</dt><dd${red ? ' class="red"' : ''}>${escape(text)}</dd>`
    const answer = /^2\d\d [{["]/.test(result.actual) ? 'The entry was saved' : result.actual.slice(0, 220)
    await card.setContent(`<style>
      body{margin:0;font:15px/1.45 Arial,'Noto Sans Devanagari',sans-serif;color:#1f2937;width:1280px}
      header{padding:18px 24px 16px;border-bottom:1px solid #d1d5db} h1{font-size:20px;margin:0 0 10px}
      dl{display:grid;grid-template-columns:110px 1fr;gap:4px 12px;margin:0} dt{color:#6b7280} dd{margin:0;overflow-wrap:anywhere} .red{color:#b91c1c;font-weight:700}
      p{margin:10px 0 0;color:#6b7280} img{display:block;width:1280px}
    </style><header><h1>${escape(`${['hrms', 'crm'].includes(result.module) ? result.module.toUpperCase() : result.module[0].toUpperCase() + result.module.slice(1)}, ${result.area}: ${result.case}`)}</h1><dl>
      ${line('Sent', withoutIds(result.input).slice(0, 330))}${line('Expected', result.expected)}${line('Got', answer, true)}</dl>
      <p>${marked ? 'The app after this entry. The entry is in the red frame.' : 'The page of the app for this entry.'}</p></header><img src="data:image/jpeg;base64,${screen}">`)
    await card.screenshot({ path: path.join(pictures, `${result.id}.jpg`), type: 'jpeg', quality: 82, fullPage: true })
  } catch (error) {
    console.log(`No picture of ${result.id}: ${error instanceof Error ? error.message.split('\n')[0] : error}`)
  } finally {
    await context.close()
  }
}

const failed = results.filter(({ result }) => result === 'FAIL')
const isMissing = ({ id }: Result) => !fs.existsSync(path.join(pictures, `${id}.jpg`))
// Four at a time, and then one by one what did not work while the machine was busy.
for (const atOnce of [4, 1]) {
  const queue = failed.filter(isMissing)
  await Promise.all(Array.from({ length: atOnce }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await take(next) }))
}
await browser.close()
console.log(`Pictures: ${fs.readdirSync(pictures).length} of ${failed.length} in ${pictures}`)
