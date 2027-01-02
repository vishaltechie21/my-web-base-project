import { ids, newKey, send, type Answer, type Suite } from '../client.mts'

const USUAL = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost']
const PROPERTY = ['Site Visit', 'Quotation', 'Negotiation'].map((key) => ({ key, label: key, active: false }))

/** What a loan agency saves. */
const loanStages = [
  { key: 'Qualified', label: 'Interested', form: 'none' },
  { label: 'Documents Collected' },
  { label: 'Sent to Bank' },
  ...PROPERTY,
  { key: 'Closed Won', label: 'Loan Disbursed', form: 'won_amount' },
  { key: 'Closed Lost', label: 'Rejected' },
]

export async function crmCases({ entry }: Suite) {
  const mine = `/deal-stages/${ids.companyA}`
  const theirs = `/deal-stages/${ids.companyB}`
  const names = (answer: Answer) => (answer.data?.stages ?? []).filter((stage: any) => stage.active).map((stage: any) => stage.key)
  const phone = (number: number) => `98765${String(number).padStart(5, '0')}`
  const makeDeal = async (who: 'owner' | 'otherCompany', number: number, deal_stage: string, extra: object = {}) => {
    const organization_id = who === 'owner' ? ids.companyA : ids.companyB
    const { data } = await send(who, 'POST', '/leads', { id: newKey(), name: `Buyer ${number}`, phone: phone(number), organization_id, is_deal: true, deal_stage, ...extra })
    return String(data?.id ?? data?.lead?.id)
  }
  const saving = (stages: object[], updatedAt: string | null, moves: object = {}) => ({ stages, updatedAt, moves })

  // A company that changes nothing
  const usual = await entry('Deal stages', 'the usual stages without any setting', ['owner', 'GET', mine],
    { says: 'The six usual stages', when: (answer) => answer.status === 200 && names(answer).join() === USUAL.join() && answer.data.updatedAt === null })
  await entry('Deal stages', 'another company opens them', ['otherCompany', 'GET', mine], 'refused')
  await entry('Deal stages', 'HR changes them', ['hr', 'PUT', mine, saving(loanStages, null)], 'refused')
  await entry('Deal stages', 'another company changes them', ['otherCompany', 'PUT', mine, saving(loanStages, null)], 'refused')
  const builder = await makeDeal('otherCompany', 1, 'Qualified')
  await entry('Deal', 'a builder moves a deal to a site visit', ['otherCompany', 'PUT', `/leads/${builder}`, { deal_stage: 'Site Visit' }], 'saved')
  await entry('Deal', 'a stage that does not exist', ['otherCompany', 'PUT', `/leads/${builder}`, { deal_stage: 'King' }], 'refused')

  // Wrong settings
  await entry('Deal stages', 'two stages with one name', ['owner', 'PUT', mine, saving([...loanStages, { label: 'rejected' }], null)], 'refused')
  await entry('Deal stages', 'a stage without a name', ['owner', 'PUT', mine, saving([...loanStages, { label: '' }], null)], 'refused')
  await entry('Deal stages', 'a unit stage while winning asks for no unit', ['owner', 'PUT', mine,
    saving(usual.data.stages.map((stage: any) => (stage.key === 'Closed Won' ? { ...stage, form: 'won_amount' } : stage)), null)], 'refused')

  // A loan agency, with two deals in a stage it does not need
  const first = await makeDeal('owner', 2, 'Site Visit')
  const second = await makeDeal('owner', 3, 'Site Visit')
  await entry('Deal stages', 'switch off a stage with deals in it', ['owner', 'PUT', mine, saving(loanStages, null)],
    { says: 'The answer asks where the 2 deals go', when: (answer) => answer.status === 409 && answer.error.includes('(2)') })
  const saved = await entry('Deal stages', 'switch it off and say where its deals go', ['owner', 'PUT', mine, saving(loanStages, null, { 'Site Visit': 'Qualified' })], 'saved')
  await entry('Deal stages', 'the deals are in the chosen stage', ['owner', 'GET', `/leads/${second}`],
    { says: 'The deal is in Qualified', when: (answer) => (answer.data?.lead ?? answer.data)?.deal_stage === 'Qualified' })
  await entry('Deal stages', 'save over the change of somebody else', ['owner', 'PUT', mine, saving(loanStages, null)], 'refused')
  await entry('Deal', 'move to a stage of the company', ['owner', 'PUT', `/leads/${first}`, { deal_stage: 'Sent to Bank' }], 'saved')
  await entry('Deal', 'move to a stage that is switched off', ['owner', 'PUT', `/leads/${first}`, { deal_stage: 'Quotation' }], 'refused')
  await entry('Deal', 'another company uses this stage', ['otherCompany', 'PUT', `/leads/${builder}`, { deal_stage: 'Sent to Bank' }], 'refused')
  await entry('Deal', 'the number of deals in each stage', ['owner', 'GET', '/deals/stage-counts'],
    { says: '1 deal is Sent to Bank and 1 is Interested', when: (answer) => answer.data?.stageCounts?.['Sent to Bank'] === 1 && answer.data?.qualifiedCount === 1 })
  await entry('Deal', 'the deals of one stage', ['owner', 'GET', '/deals?viewType=all&stageFilter=Sent%20to%20Bank'],
    { says: 'One deal', when: (answer) => answer.data?.rows?.length === 1 })
  await entry('Deal', 'win without a unit', ['owner', 'PUT', `/leads/${first}`, { deal_stage: 'Closed Won', deal_value: 500000 }], 'saved')

  // A lead that wants a visit, in a company without visits
  const visitor = await makeDeal('owner', 4, 'Qualified', { subsource: 'Site Visit' })
  await entry('Deal', 'opening a lead does not bring back a stage that is off', ['owner', 'GET', `/leads/${visitor}`],
    { says: 'The deal stays in Qualified', when: (answer) => (answer.data?.lead ?? answer.data)?.deal_stage === 'Qualified' })

  // Rename
  const renamed = saved.data.stages.map((stage: any) => (stage.key === 'Sent to Bank' ? { ...stage, label: 'With the Bank' } : stage))
  await entry('Deal stages', 'rename a stage', ['owner', 'PUT', mine, saving(renamed, saved.data.updatedAt)],
    { says: 'The key stays and the name changes', when: (answer) => answer.status === 200 && answer.data.stages.some((stage: any) => stage.key === 'Sent to Bank' && stage.label === 'With the Bank') })
}
