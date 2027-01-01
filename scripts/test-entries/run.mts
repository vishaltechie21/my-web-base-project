/** Runs the cases and writes them to test-results/entries.json. A failed case is a finding and does not stop the run. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { suite, type Suite } from './client.mts'
import { crmCases } from './cases/crm.mts'
import { factoryCases } from './cases/factory.mts'
import { hospitalCases } from './cases/hospital.mts'
import { hrmsCases } from './cases/hrms.mts'

const MODULES: Record<string, (suite: Suite) => Promise<void>> = { hrms: hrmsCases, factory: factoryCases, hospital: hospitalCases, crm: crmCases }
const asked = process.argv.slice(2).filter((name) => name in MODULES)

const results = (
  await Promise.all((asked.length ? asked : Object.keys(MODULES)).map(async (name) => {
    const cases = suite(name)
    try {
      await MODULES[name](cases)
    } catch (error) {
      cases.note('run', 'the cases run to the end', '', 'Every case runs', `Stopped after ${cases.results.at(-1)?.case}: ${error instanceof Error ? error.message : error}`, false)
    }
    return cases.results
  }))
).flat()

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results/entries.json')
fs.mkdirSync(path.dirname(file), { recursive: true })
fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), results }, null, 1))

const failed = results.filter(({ result }) => result === 'FAIL')
for (const { id, input, expected, actual } of failed) console.log(`FAIL ${id}\n  sent     ${input}\n  expected ${expected}\n  got      ${actual}`)
for (const name of Object.keys(MODULES)) {
  const own = results.filter(({ module }) => module === name)
  if (own.length) console.log(`${name}: ${own.filter(({ result }) => result === 'PASS').length} of ${own.length} passed`)
}
console.log(`Results: ${file}`)
process.exit(failed.length ? 1 : 0)
