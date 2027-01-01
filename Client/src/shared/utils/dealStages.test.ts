import { describe, expect, it } from 'vitest'
import { applyStageSet, DEFAULT_STAGES, orderCards, STAGE_SETS, stageBadgeClass, stageLabel, stagesFor, type DealStage } from './dealStages'

const setOf = (id: string) => STAGE_SETS.find((set) => set.id === id)!.stages

describe('deal stages', () => {
  it('shows the label, and the key of a stage nobody knows', () => {
    const stages: DealStage[] = [{ ...DEFAULT_STAGES[0], label: 'Interested' }]
    expect(stageLabel('Qualified', stages)).toBe('Interested')
    expect(stageLabel(null, stages)).toBe('Interested')
    expect(stageLabel('Gone', stages)).toBe('Gone')
    expect(stageBadgeClass('Gone', stages)).toContain('neutral')
  })

  it('keeps the stage of the deal in the bar when it is switched off', () => {
    const stages = DEFAULT_STAGES.map((stage) => ({ ...stage, active: stage.key !== 'Quotation' }))
    expect(stagesFor('Site Visit', stages).map(({ key }) => key)).not.toContain('Quotation')
    expect(stagesFor('Quotation', stages).map(({ key }) => key)).toContain('Quotation')
  })

  it('puts a set over the stages and brings a former stage back with its key', () => {
    const loan = applyStageSet(setOf('loan'), DEFAULT_STAGES)
    expect(loan.filter(({ active }) => active).map(({ label }) => label)).toEqual(['Interested', 'Documents Collected', 'Sent to Bank', 'Sanctioned', 'Loan Disbursed', 'Rejected'])
    expect(loan.at(-1)?.key).toBe('Closed Lost')
    const saved = loan.map((stage) => ({ ...stage, key: stage.key ?? stage.label }))
    const property = applyStageSet(setOf('property'), saved)
    expect(property.filter(({ active }) => active)).toEqual(DEFAULT_STAGES)
    expect(applyStageSet(setOf('loan'), property).filter(({ active }) => active).every(({ key }) => key)).toBe(true)
  })

  it('never asks for a unit in a set without property', () => {
    for (const { id, stages } of STAGE_SETS.filter(({ id }) => id !== 'property')) {
      expect(stages.every(({ form }) => ['none', 'won_amount', 'lost'].includes(form)), id).toBe(true)
    }
  })

  it('keeps the order of the cards and gives a new card its usual place', () => {
    expect(orderCards([], ['all', 'a', 'other'])).toEqual(['all', 'a', 'other'])
    expect(orderCards(['other', 'all', 'gone', 'a'], ['all', 'a', 'b', 'other'])).toEqual(['other', 'all', 'a', 'b'])
  })
})
