/**
 * Turns test-results/entries.json into the rows for the Google Sheet, and only those that changed.
 *
 *   node --import tsx scripts/test-entries/sheet-rows.mts <file with the tab "Cases", columns A:I>
 *
 * The file is what the connector returned. Without it every case is new. A case tried by hand can be
 * added to entries.json in the same shape first.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Result } from './client.mts'

type Row = string[]

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results/entries.json')
const { at, results } = JSON.parse(fs.readFileSync(file, 'utf8')) as { at: string; results: Result[] }
const now = new Date(at).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 16)
const NAMES: Record<string, string> = { hrms: 'HRMS', factory: 'Factory', hospital: 'Hospital' }

/** The connector's answer may be wrapped in text, so the rows are looked for. */
function rowsOf(name?: string): Row[] {
  if (!name) return []
  const find = (value: any): Row[] | null => {
    if (typeof value === 'string' && value.includes('"values"')) return find(JSON.parse(value))
    if (value && Array.isArray(value.values)) return value.values
    for (const inner of value && typeof value === 'object' ? Object.values(value) : []) {
      const rows = find(inner)
      if (rows) return rows
    }
    return null
  }
  const rows = find(JSON.parse(fs.readFileSync(name, 'utf8')))
  if (!rows) throw new Error(`No rows in ${name}`)
  return rows
}

/** A saved entry answers with the whole record, which says nothing to a reader. */
const got = (actual: string) => (/^2\d\d [{["]/.test(actual) ? 'The entry was saved' : actual.replace(/^(\d{3}) (?!and )/, 'Answer $1: ')).slice(0, 250)
// "=" and "+" at the start would be read as a formula.
const plain = (value: string) => value.replace(/^[=+]/, "'$&")

function severity({ id, actual }: Result): string {
  if (/another-company|own$|double-click|at-once|more-than|negative-stock/.test(id)) return 'High'
  return /^2/.test(actual) ? 'Medium' : 'Low'
}

const known = new Map(rowsOf(process.argv[2]).map((row, index) => [row[0], { line: index + 1, result: row[7] }]))

const changedCases: Array<{ range: string; values: Row[] }> = []
const newCases: Row[] = []
const nowFailing: Row[] = []
const nowPassing: string[] = []
const stillFailing: string[] = []
for (const result of results) {
  const answer = plain(got(result.actual))
  const old = known.get(result.id)
  if (!old) newCases.push([result.id, NAMES[result.module], result.area, result.case, plain(result.input), result.expected, answer, result.result, now])
  else if (old.result !== result.result) changedCases.push({ range: `Cases!G${old.line}:I${old.line}`, values: [[answer, result.result, now]] })

  // "Bugs", columns B to N. The number in column A is the next free one.
  if (result.result === 'PASS') {
    if (old?.result === 'FAIL') nowPassing.push(result.id)
  } else if (old?.result === 'FAIL') stillFailing.push(result.id)
  else nowFailing.push([now, NAMES[result.module], result.area, result.case, plain(result.input), result.expected, answer, severity(result), 'Open', '', '', '', result.id])
}
const missing = [...known.keys()].filter((id) => id !== 'Case ID' && !results.some((result) => result.id === id))
const count = (module: string, wanted?: string) => results.filter((row) => row.module === module && (!wanted || row.result === wanted)).length
const failed = results.filter(({ result }) => result === 'FAIL').length
const run = [now, results.length, results.length - failed, failed, ...Object.keys(NAMES).map((name) => `${count(name, 'PASS')} of ${count(name)}`), nowFailing.length]
console.log(JSON.stringify({ run, changedCases, newCases, nowFailing, nowPassing, stillFailing, missing }, null, 1))
