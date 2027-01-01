/** What every case uses: signing in as somebody, sending an entry, and noting what came back. */
import crypto from 'node:crypto'

const base = `http://127.0.0.1:${process.env.API_PORT}/api`
const COMPANY_A = 'a0000000-0000-4000-8000-000000000001'
const COMPANY_B = 'b0000000-0000-4000-8000-000000000001'
const PEOPLE = {
  owner: { id: COMPANY_A, role: 'organization', company: COMPANY_A },
  hr: { id: 'a0000000-0000-4000-8000-000000000002', role: 'hr', company: COMPANY_A },
  worker: { id: 'a0000000-0000-4000-8000-000000000003', role: 'other', company: COMPANY_A },
  viewer: { id: 'a0000000-0000-4000-8000-000000000004', role: 'other', company: COMPANY_A },
  otherCompany: { id: COMPANY_B, role: 'organization', company: COMPANY_B },
  nobody: null,
}
export type Who = keyof typeof PEOPLE
export const ids = { companyA: COMPANY_A, companyB: COMPANY_B, hr: PEOPLE.hr.id, worker: PEOPLE.worker.id, workerOfB: 'b0000000-0000-4000-8000-000000000003', doctor: 'a0000000-0000-4000-8000-0000000000d1' }
export const unknownId = '99999999-0000-4000-8000-000000000009'
export const newKey = () => crypto.randomUUID()
export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

export interface Answer { status: number; data: any; error: string }
export interface Result { id: string; module: string; area: string; case: string; input: string; expected: string; actual: string; result: 'PASS' | 'FAIL' }

/** What the web app keeps after a sign-in. */
export async function sessionOf(who: Who) {
  const person = PEOPLE[who]!
  const { data } = await send(who, 'GET', `/users/profile/${person.id}`)
  return { ...data, id: person.id, user_id: person.id, role: person.role, organization_id: person.company, token: token(who) }
}

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
function token(who: Who) {
  const person = PEOPLE[who]
  if (!person) return null
  const head = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ userId: person.id, userRole: person.role, role: person.role, organizationId: person.company, exp: 4e9 })}`
  return `${head}.${crypto.createHmac('sha256', process.env.TEST_JWT_SECRET ?? '').update(head).digest('base64url')}`
}

export async function send(who: Who, method: string, path: string, body?: unknown): Promise<Answer> {
  const key = token(who)
  const response = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let json: any = {}
  try { json = JSON.parse(text) } catch { json = { error: text.slice(0, 200) } }
  const error = json.error ?? json.message ?? ''
  return { status: response.status, data: json.data ?? json, error: typeof error === 'string' ? error : JSON.stringify(error) }
}

/** Saved: 2xx. Refused: 4xx, because a wrong entry is the fault of the entry and not of the server. */
type Expectation = 'saved' | 'refused' | { says: string; when: (answer: Answer) => boolean }
const EXPECTED = { saved: 'The entry is saved', refused: 'The entry is refused with a clear message' }
const meets = (expected: Expectation, answer: Answer) =>
  expected === 'saved' ? answer.status >= 200 && answer.status < 300
  : expected === 'refused' ? answer.status >= 400 && answer.status < 500 && answer.error !== ''
  : expected.when(answer)

export function suite(module: string) {
  const results: Result[] = []
  const note = (area: string, name: string, input: string, expected: string, actual: string, passed: boolean) =>
    void results.push({
      id: `${module}-${area}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
      module, area, case: name, input: input.slice(0, 400), expected, actual: actual.slice(0, 400), result: passed ? 'PASS' : 'FAIL',
    })
  return {
    results,
    note,
    /** One entry and what must happen to it. The answer comes back for the next step. */
    async entry(area: string, name: string, request: [who: Who, method: string, path: string, body?: unknown], expected: Expectation): Promise<Answer> {
      const [who, method, path, body] = request
      const answer = await send(...request)
      note(area, name, `${who} ${method} ${path} ${body === undefined ? '' : JSON.stringify(body)}`, typeof expected === 'string' ? EXPECTED[expected] : expected.says,
        `${answer.status} ${answer.error || JSON.stringify(answer.data) || ''}`, meets(expected, answer))
      return answer
    },
  }
}
export type Suite = ReturnType<typeof suite>
