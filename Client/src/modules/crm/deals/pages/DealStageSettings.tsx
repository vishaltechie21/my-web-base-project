/** The stages of a deal, as this company calls them. This is how one CRM fits property, loans, insurance and any other sale. */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import { Alert, Button, FormField, FormSection, Input, PageHeader, Select } from '@shared/components/ui'
import Loader from '@shared/components/Loader'
import { dealStageApi } from '@shared/api/dealStageApi'
import { dealStagesKey, useDealStages } from '@shared/hooks/useDealStages'
import {
  applyStageSet,
  isClosedStage,
  isFixedStage,
  STAGE_SETS,
  stageBadgeClass,
  stageIcon,
  type DealStageSettings,
  type DraftStage,
  type StageColor,
} from '@shared/utils/dealStages'
import { errorMessage } from '@shared/utils/errorMessage'

const COLORS: { value: StageColor; label: string }[] = [
  { value: 'success', label: 'Green' },
  { value: 'primary', label: 'Main colour' },
  { value: 'info', label: 'Blue' },
  { value: 'warning', label: 'Orange' },
  { value: 'purple', label: 'Purple' },
  { value: 'error', label: 'Red' },
  { value: 'neutral', label: 'Grey' },
]
/** Where a company can choose what is asked. */
const CHOICES: Record<string, { value: string; label: string }[]> = {
  Qualified: [{ value: 'project', label: 'Ask for the project' }, { value: 'none', label: 'Ask nothing' }],
  'Closed Won': [{ value: 'won_unit', label: 'Ask for the unit and the amount' }, { value: 'won_amount', label: 'Ask for the amount' }],
}
const ASKS: Record<string, string> = {
  none: 'Asks nothing',
  visit: 'Asks for the day of the visit',
  quotation: 'Makes a quotation for a unit',
  unit_hold: 'Puts a unit on hold',
  lost: 'Asks for the reason',
}

/** A stage while it is edited. `id` holds a row together while its name is typed. */
type Row = DraftStage & { id: string }
/** What the server answers when a stage that is switched off still has deals. */
interface OpenMove { key: string; label: string; deals: number }

const toRows = (stages: DraftStage[]): Row[] => stages.map((stage) => ({ ...stage, id: stage.key ?? `new-${stage.label}` }))

export default function DealStageSettingsPage() {
  const [params] = useSearchParams()
  const { stages, updatedAt, company, isLoaded, error } = useDealStages(params.get('organizationId'))
  if (!company) return <Alert>Open a company first, then its deal stages.</Alert>
  if (error) return <Alert>{errorMessage(error)}</Alert>
  if (!isLoaded) return <Loader />
  return <StageEditor key={`${company}:${updatedAt}`} company={company} saved={{ stages, updatedAt }} />
}

function StageEditor({ company, saved }: { company: string; saved: DealStageSettings }) {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState(() => toRows(saved.stages))
  const [moves, setMoves] = useState<Record<string, string>>({})
  const on = rows.filter(({ active }) => active)
  const off = rows.filter(({ active }) => !active)

  const save = useMutation({
    mutationFn: () => dealStageApi.save(company, { stages: rows.map(({ id: _id, ...stage }) => stage), moves, updatedAt: saved.updatedAt }),
    onSuccess: (settings) => {
      toast.success('Deal stages saved')
      queryClient.setQueryData(dealStagesKey(company), settings)
    },
  })
  const openMoves = ((save.error as { details?: { stages?: OpenMove[] } } | null)?.details?.stages ?? []).filter(({ key }) => off.some((row) => row.key === key))
  const targets = on.filter(({ key }) => key && !isClosedStage(key)).map(({ key, label }) => ({ value: key!, label }))

  const patch = (id: string, change: Partial<DraftStage>) => setRows((all) => all.map((row) => (row.id === id ? { ...row, ...change } : row)))
  /** Changes places with the next row that is on, so the rows that are off are not in the way. */
  const swap = (id: string, step: 1 | -1) =>
    setRows((all) => {
      const visible = all.filter(({ active }) => active)
      const other = visible[visible.findIndex((row) => row.id === id) + step]
      const next = [...all]
      const from = all.findIndex((row) => row.id === id)
      const to = all.indexOf(other)
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
  const add = () =>
    setRows((all) => {
      const end = all.findIndex(({ key }) => isClosedStage(key))
      return [...all.slice(0, end), { id: `new-${Date.now()}`, label: '', form: 'none', color: 'primary', active: true }, ...all.slice(end)]
    })
  const remove = ({ id, key }: Row) => (key ? patch(id, { active: false }) : setRows((all) => all.filter((row) => row.id !== id)))
  const canSwap = (index: number, step: 1 | -1) => Boolean(on[index + step]) && !isFixedStage(on[index].key) && !isFixedStage(on[index + step].key)

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 pb-6 pt-2">
      <PageHeader title="Deal Stages" icon="fa-solid fa-list-check" actions={<Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>Save</Button>} />
      {save.isError && openMoves.length === 0 && <Alert>{errorMessage(save.error)}</Alert>}

      {openMoves.length > 0 && (
        <FormSection title="Where do these deals go?" description="These stages are switched off but still have deals. Choose a stage for them, then save.">
          <div className="grid gap-3 sm:grid-cols-2">
            {openMoves.map(({ key, label, deals }) => (
              <FormField key={key} label={`${label}: ${deals} ${deals === 1 ? 'deal' : 'deals'}`} required>
                <Select value={moves[key] ?? ''} placeholder="Choose a stage" options={targets} onChange={(event) => setMoves((all) => ({ ...all, [key]: event.target.value }))} />
              </FormField>
            ))}
          </div>
        </FormSection>
      )}

      <FormSection title="Start from" description="Fills in the stages below. Nothing changes until you save.">
        <div className="flex flex-wrap gap-2">
          {STAGE_SETS.map(({ id, name, icon, stages }) => (
            <Button key={id} variant="secondary" size="sm" icon={`fa-solid ${icon}`} onClick={() => setRows((all) => toRows(applyStageSet(stages, all)))}>{name}</Button>
          ))}
        </div>
      </FormSection>

      <FormSection title="Your stages" description="A new name also shows on old deals. The first stage, won and lost are always there.">
        <div className="mb-3 flex flex-wrap items-center gap-1.5" aria-label="How it looks">
          {on.map(({ id, key, label, color }) => (
            <span key={id} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${stageBadgeClass(key ?? id, [{ key: key ?? id, label, color, form: 'none', active: true }])}`}>
              <i className={`fa-solid ${stageIcon(key)}`} aria-hidden /> {label || 'New stage'}
            </span>
          ))}
        </div>
        <ul className="space-y-2">
          {on.map((row, index) => (
            <li key={row.id} className="grid items-center gap-2 rounded-lg border border-neutral-200 p-2 sm:grid-cols-[auto_1fr_9rem_15rem_auto]">
              <div className="flex gap-1">
                <Button variant="ghost" size="xs" icon="fa-solid fa-arrow-up" iconOnly aria-label={`Move ${row.label || 'new stage'} up`} disabled={!canSwap(index, -1)} onClick={() => swap(row.id, -1)} />
                <Button variant="ghost" size="xs" icon="fa-solid fa-arrow-down" iconOnly aria-label={`Move ${row.label || 'new stage'} down`} disabled={!canSwap(index, 1)} onClick={() => swap(row.id, 1)} />
              </div>
              <Input aria-label={`Name of stage ${index + 1}`} placeholder="Name, such as Documents Collected" maxLength={40} value={row.label} onChange={(event) => patch(row.id, { label: event.target.value })} />
              {isClosedStage(row.key) ? <span /> : (
                <Select aria-label={`Colour of stage ${index + 1}`} value={row.color} options={COLORS} onChange={(event) => patch(row.id, { color: event.target.value as StageColor })} />
              )}
              {CHOICES[row.key ?? ''] ? (
                <Select aria-label={`What stage ${index + 1} asks`} value={row.form} options={CHOICES[row.key!]} onChange={(event) => patch(row.id, { form: event.target.value as DraftStage['form'] })} />
              ) : (
                <span className="px-1 text-sm text-neutral-600">{ASKS[row.form]}</span>
              )}
              {isFixedStage(row.key) ? <span className="w-7" /> : (
                <Button variant="ghost" size="xs" icon="fa-solid fa-xmark" iconOnly aria-label={`Switch off ${row.label || 'new stage'}`} title="Switch off" onClick={() => remove(row)} />
              )}
            </li>
          ))}
        </ul>
        <Button className="mt-2" variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={add}>Add stage</Button>
      </FormSection>

      {off.length > 0 && (
        <FormSection title="Switched off" description="Old deals and their history still show these names.">
          <div className="flex flex-wrap gap-2">
            {off.map(({ id, label }) => (
              <Button key={id} variant="secondary" size="sm" icon="fa-solid fa-plus" aria-label={`Use ${label} again`} onClick={() => patch(id, { active: true })}>{label}</Button>
            ))}
          </div>
        </FormSection>
      )}
    </div>
  )
}
