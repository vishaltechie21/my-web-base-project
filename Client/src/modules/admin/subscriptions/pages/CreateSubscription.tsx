import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import type { SubscriptionType } from '@shared/types/subscription'
import type { CRMFeature } from '@shared/types/user'
import Loader from '@shared/components/Loader'
import {
  Alert,
  Button,
  CustomSelect,
  Form,
  FormActions,
  FormField,
  FormFieldSpan,
  FormGrid,
  FormSection,
  Input,
  PageHeader,
  Textarea,
} from '@shared/components/ui'
import { UserService } from '@shared/api/userService'
import { errorMessage } from '@shared/utils/errorMessage'
import { formatCurrency, planTotalPrice } from '@shared/utils/subscriptionUtils'
import { SubscriptionService } from '../api/subscriptionService'
import { useSubscriptionCatalog } from '../api/useSubscriptionCatalog'
import { AddonPicker, PlanPicker, SubscriptionTypePicker } from '../components/SubscriptionPickers'

const DAYS_FOR: Record<SubscriptionType, string> = { trial: '14', subscription: '365' }

const wholeNumber = (value: string, min: number) => /^\d+$/.test(value) && Number(value) >= min

/** Administrator: a subscription for an organization that has none yet. */
export default function CreateSubscription() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const catalog = useSubscriptionCatalog()
  const waiting = useQuery({
    queryKey: ['organizations-without-subscription'],
    queryFn: async () => {
      const [users, subscriptions] = await Promise.all([
        UserService.listUsers({ role: 'organization' }),
        SubscriptionService.getAllSubscriptions({ page_size: 500 }),
      ])
      const subscribed = new Set(subscriptions.data.map((entry) => entry.organization_id))
      return users.filter((user) => user.role === 'organization' && !subscribed.has(user.id))
    },
  })

  const [organizationId, setOrganizationId] = useState('')
  const [type, setType] = useState<SubscriptionType>('trial')
  const [planId, setPlanId] = useState('')
  const [chosen, setChosen] = useState<CRMFeature[]>([])
  const [durationDays, setDurationDays] = useState(DAYS_FOR.trial)
  const [graceDays, setGraceDays] = useState('7')
  const [maxUsers, setMaxUsers] = useState('0')
  const [notes, setNotes] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const plans = useMemo(() => catalog.data?.plans ?? [], [catalog.data])
  const addons = useMemo(() => catalog.data?.addons ?? [], [catalog.data])
  const plan = plans.find((entry) => entry.id === planId)
  const offered = addons.filter((addon) => !plan?.included_modules.includes(addon.module_key))
  const picked = offered.filter((addon) => chosen.includes(addon.module_key))
  const total = plan ? planTotalPrice(plan, addons) + picked.reduce((sum, addon) => sum + addon.price, 0) : 0

  const create = useMutation({
    mutationFn: () =>
      SubscriptionService.createSubscription(organizationId, {
        plan_template_id: planId,
        subscription_type: type,
        duration_days: Number(durationDays),
        grace_period_days: Number(graceDays),
        addon_modules: picked.map((addon) => addon.module_key),
        max_users: Number(maxUsers),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizations-without-subscription'] })
      toast.success('Subscription created')
      navigate('/subscriptions/active')
    },
    onError: (error) => setProblem(errorMessage(error)),
  })

  const submit = () => {
    const found = !organizationId
      ? 'Choose an organization.'
      : !plan
        ? 'Choose a plan.'
        : !wholeNumber(durationDays, 1)
          ? 'Duration must be at least 1 day.'
          : !wholeNumber(graceDays, 0)
            ? 'Grace period must be 0 or more days.'
            : !wholeNumber(maxUsers, 0)
              ? 'Users must be 0 or more.'
              : null
    setProblem(found)
    if (!found) create.mutate()
  }

  const loadError = catalog.error ?? waiting.error

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Create Subscription"
        subtitle="Give an existing organization a plan. New customers get one in Add Organization."
        icon="fas fa-file-invoice-dollar"
        onBack={() => navigate('/subscriptions/active')}
      />

      {catalog.isLoading || waiting.isLoading ? (
        <Loader embedded label="Loading plans..." />
      ) : loadError ? (
        <Alert
          action={
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                void catalog.refetch()
                void waiting.refetch()
              }}
            >
              Try again
            </Button>
          }
        >
          {errorMessage(loadError)}
        </Alert>
      ) : (
        <Form className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5" onSubmit={submit}>
          <FormSection title="Organization" icon="fas fa-building">
            <FormGrid columns={2}>
              <FormField
                label="Organization"
                required
                hint={
                  waiting.data?.length
                    ? 'Only organizations without a subscription are listed.'
                    : 'Every organization already has a subscription.'
                }
              >
                <CustomSelect
                  fullWidth
                  value={organizationId}
                  onChange={(value) => setOrganizationId(String(value))}
                  placeholder="Choose an organization"
                  options={(waiting.data ?? []).map((entry) => ({ value: entry.id, label: `${entry.name} (${entry.email})` }))}
                />
              </FormField>
            </FormGrid>
          </FormSection>

          <FormSection title="Subscription type" icon="fas fa-credit-card">
            <SubscriptionTypePicker
              value={type}
              onChange={(next) => {
                setType(next)
                setDurationDays(DAYS_FOR[next])
              }}
            />
          </FormSection>

          <FormSection title="Plan" icon="fas fa-layer-group">
            <PlanPicker plans={plans} addons={addons} value={planId} onChange={(next) => setPlanId(next.id)} />
          </FormSection>

          {plan && (
            <FormSection title="Add-ons" icon="fas fa-puzzle-piece" description="Optional modules on top of the plan.">
              <AddonPicker
                addons={offered}
                selected={chosen}
                onToggle={(key) =>
                  setChosen((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))
                }
              />
            </FormSection>
          )}

          <FormSection title="Period and limits" icon="fas fa-calendar-days">
            <FormGrid columns={4}>
              <FormField label="Duration (days)" required>
                <Input type="number" min={1} value={durationDays} onChange={(event) => setDurationDays(event.target.value)} />
              </FormField>
              <FormField label="Grace period (days)" required>
                <Input type="number" min={0} value={graceDays} onChange={(event) => setGraceDays(event.target.value)} />
              </FormField>
              <FormField
                label="Maximum users"
                hint={`0 uses the plan limit${plan ? ` (${plan.max_users === 0 ? 'unlimited' : plan.max_users})` : ''}.`}
              >
                <Input type="number" min={0} value={maxUsers} onChange={(event) => setMaxUsers(event.target.value)} />
              </FormField>
              <FormField label="Total price">
                <Input readOnly value={formatCurrency(total)} className="font-semibold" />
              </FormField>
              <FormFieldSpan>
                <FormField label="Notes">
                  <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
                </FormField>
              </FormFieldSpan>
            </FormGrid>
          </FormSection>

          {problem && <Alert>{problem}</Alert>}

          <FormActions>
            <Button variant="secondary" onClick={() => navigate('/subscriptions/active')}>
              Cancel
            </Button>
            <Button type="submit" icon="fas fa-check" loading={create.isPending}>
              Create Subscription
            </Button>
          </FormActions>
        </Form>
      )}
    </div>
  )
}
