import { useState } from 'react'
import { Form, FormField, Input, Modal } from '@shared/components/ui'
import { FormActions } from '@shared/components/ui/FormActions'
import { ALL_WEEK_DAYS, DAY_LABELS } from '@hrms/attendance/api/workingDayPlanService'
import type { CreateWorkingDayPlanData, WeekDay, WorkingDayPlan } from '@hrms/types'

interface WorkingDayPlanFormModalProps {
  plan: WorkingDayPlan | null
  /** Every plan, to refuse a second one with the same name. */
  plans: WorkingDayPlan[]
  saving: boolean
  onClose: () => void
  onSave: (values: CreateWorkingDayPlanData) => void
}

const MONDAY_TO_FRIDAY: WeekDay[] = [1, 2, 3, 4, 5]

export default function WorkingDayPlanFormModal({
  plan,
  plans,
  saving,
  onClose,
  onSave,
}: WorkingDayPlanFormModalProps) {
  const [name, setName] = useState(plan?.plan_name ?? '')
  const [days, setDays] = useState<WeekDay[]>(plan?.working_days ?? MONDAY_TO_FRIDAY)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const holidays = ALL_WEEK_DAYS.filter((day) => !days.includes(day))

  const toggleDay = (day: WeekDay) =>
    setDays((current) =>
      current.includes(day)
        ? current.filter((other) => other !== day)
        : [...current, day].sort((a, b) => a - b)
    )

  const handleSubmit = () => {
    const planName = name.trim()
    const next: Record<string, string> = {}
    if (!planName) next['plan-name'] = 'Plan name is required'
    else if (
      plans.some(
        (other) => other.id !== plan?.id && other.plan_name.toLowerCase() === planName.toLowerCase()
      )
    )
      next['plan-name'] = 'A plan with this name already exists'
    if (days.length === 0) next['plan-days'] = 'Select at least one working day'
    setErrors(next)
    if (Object.keys(next).length === 0) onSave({ plan_name: planName, working_days: days })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={plan ? 'Edit working days' : 'New working-day plan'}
      icon="fa-solid fa-calendar-week"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="plan-form"
          submitLabel={plan ? 'Save changes' : 'Create plan'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form id="plan-form" errors={errors} onSubmit={handleSubmit} className="max-w-3xl">
        <FormField label="Plan name" htmlFor="plan-name" required>
          <Input
            id="plan-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Standard Mon–Fri"
            maxLength={50}
            autoFocus
          />
        </FormField>
        <FormField
          label="Working days"
          htmlFor="plan-days"
          required
          hint={
            holidays.length > 0
              ? `Weekly off: ${holidays.map((day) => DAY_LABELS[day]).join(', ')}`
              : 'No weekly off'
          }
        >
          <div id="plan-days" role="group" aria-label="Working days" className="grid grid-cols-7 gap-1.5 sm:flex">
            {ALL_WEEK_DAYS.map((day) => {
              const isOn = days.includes(day)
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => toggleDay(day)}
                  className={`h-10 cursor-pointer rounded-lg border text-xs font-semibold transition-colors sm:h-8 sm:w-12 ${
                    isOn
                      ? 'border-primary bg-primary text-white'
                      : 'border-neutral-300 bg-white text-neutral-600 hover:border-primary/50'
                  }`}
                >
                  {DAY_LABELS[day]}
                </button>
              )
            })}
          </div>
        </FormField>
      </Form>
    </Modal>
  )
}
