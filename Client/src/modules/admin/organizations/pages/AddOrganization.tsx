import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import type { SubscriptionType } from '@shared/types/subscription'
import Loader from '@shared/components/Loader'
import {
  Alert,
  Button,
  Form,
  FormActions,
  FormField,
  FormGrid,
  FormSection,
  Input,
  PageHeader,
  StepBar,
} from '@shared/components/ui'
import { DefaultRulesService } from '@shared/api/defaultRulesService'
import { UploadService } from '@shared/api/uploadService'
import { UserService } from '@shared/api/userService'
import { useFormContext } from '@shared/hooks/useFormContext'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { useProfile } from '@shared/hooks/useProfile'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { errorMessage } from '@shared/utils/errorMessage'
import { singleModuleOf } from '@shared/utils/features'
import { sendOrganizationWelcomeNotification } from '@shared/utils/notifications'
import { FACTORY_PERMISSIONS, HOSPITAL_PERMISSIONS, stripPermissionsForFeatures } from '@shared/utils/permissions'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import { formatCurrency, planTotalPrice } from '@shared/utils/subscriptionUtils'
import { SubscriptionService } from '@admin/subscriptions/api/subscriptionService'
import { useSubscriptionCatalog } from '@admin/subscriptions/api/useSubscriptionCatalog'
import {
  AddonPicker,
  ModuleChips,
  PlanPicker,
  SubscriptionTypePicker,
} from '@admin/subscriptions/components/SubscriptionPickers'
import PermissionChecklist from '../components/PermissionChecklist'
import PersonFields from '../components/PersonFields'
import TeamPlanner from '../components/TeamPlanner'
import { useEmailAvailability } from '../hooks/useEmailAvailability'
import { ORGANIZATIONS_KEY } from '../api/organizationAdminApi'
import { permissionTabs } from '../utils/permissionGroups'
import { EMPTY_PERSON, personError, type PersonValues } from '../utils/person'
import { agentCount, teamError, type PlannedManager } from '../utils/teamPlan'

interface SubscriptionSetup {
  type: SubscriptionType
  planId: string
  durationDays: string
  graceDays: string
  addons: CRMFeature[]
}

const NEW_SUBSCRIPTION: SubscriptionSetup = { type: 'trial', planId: '', durationDays: '14', graceDays: '7', addons: [] }
const DAYS_FOR: Record<SubscriptionType, string> = { trial: '14', subscription: '365' }

const wholeNumber = (value: string, min: number) => /^\d+$/.test(value) && Number(value) >= min

async function uploadPhoto(person: PersonValues): Promise<string | undefined> {
  return person.photoFile ? UploadService.uploadFile(person.photoFile, 'profile_images') : undefined
}

/** Administrator: a new customer organization, its plan, owner, permissions and team. */
const OWNER_PERMISSIONS = [...HOSPITAL_PERMISSIONS, ...FACTORY_PERMISSIONS]

export default function AddOrganization() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: profile } = useProfile()
  const { attemptNavigation } = useNavigationGuard()
  const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext()
  const catalog = useSubscriptionCatalog()

  const [step, setStep] = useState(0)
  const [subscription, setSubscription] = useState(NEW_SUBSCRIPTION)
  const [owner, setOwner] = useState<PersonValues>(EMPTY_PERSON)
  // Undefined until edited: then the choice follows the modules of the plan.
  const [chosenPermissions, setPermissions] = useState<OrganizationPermission[]>()
  const [managers, setManagers] = useState<PlannedManager[]>([])
  const [problem, setProblem] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [donePath, setDonePath] = useState<string | null>(null)

  const ownerEmail = useEmailAvailability(owner.email)
  const listPath = getRoleBasedRoute('/organizations', profile?.role)

  const plans = useMemo(() => catalog.data?.plans ?? [], [catalog.data])
  const addons = useMemo(() => catalog.data?.addons ?? [], [catalog.data])
  const plan = plans.find((entry) => entry.id === subscription.planId)
  const offeredAddons = addons.filter((addon) => !plan?.included_modules.includes(addon.module_key))
  const chosenAddons = offeredAddons.filter((addon) => subscription.addons.includes(addon.module_key))
  const totalPrice = plan
    ? planTotalPrice(plan, addons) + chosenAddons.reduce((total, addon) => total + addon.price, 0)
    : 0

  const features = useMemo(() => {
    const included = new Set<CRMFeature>([...(plan?.included_modules ?? []), ...subscription.addons])
    if ([...included].some((feature) => feature.startsWith('hrms_'))) included.add('personal_hrms')
    return [...included]
  }, [plan, subscription.addons])

  // Such an organization has no CRM: no lead statuses, managers or agents.
  // Its owner adds staff from Staff Logins in the Hospital or Factory module.
  const singleModule = singleModuleOf(features) !== null
  // The owner runs the whole hospital or factory, so those permissions start selected.
  const permissions = useMemo(
    () => stripPermissionsForFeatures(chosenPermissions ?? OWNER_PERMISSIONS, features),
    [chosenPermissions, features]
  )

  const tabs = permissionTabs(features, singleModule)
  // Some plans, such as Starter, have no permission to choose.
  const steps = [
    'Subscription',
    'Organization',
    ...(tabs.length > 0 ? ['Permissions'] : []),
    ...(singleModule ? [] : ['Team']),
    'Review',
  ]
  const stepName = steps[step]
  const isReview = stepName === 'Review'

  const dirty =
    subscription !== NEW_SUBSCRIPTION ||
    owner !== EMPTY_PERSON ||
    chosenPermissions !== undefined ||
    managers.length > 0

  useEffect(() => {
    setFormType('create')
    return () => {
      setFormType(null)
      setIsFormActive(false)
      setHasUserInteracted(false)
    }
  }, [setFormType, setIsFormActive, setHasUserInteracted])

  useEffect(() => {
    setIsFormActive(dirty)
    setHasUserInteracted(dirty)
  }, [dirty, setIsFormActive, setHasUserInteracted])

  useUnsavedChangesPrompt({
    active: dirty && !submitting && !donePath,
    message: 'This organization has not been created yet. Leave and lose what you entered?',
    confirmText: 'Keep editing',
    denyText: 'Discard',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: () => false,
    // Without this there is no Discard button, and no way off the page.
    onDeny: () => undefined,
    beforeUnload: true,
  })

  // After the prompt above has been switched off.
  useEffect(() => {
    if (donePath) navigate(donePath, { replace: true })
  }, [donePath, navigate])

  const goTo = (next: number) => {
    setProblem(null)
    setStep(next)
  }

  function stepProblem(): string | null {
    switch (stepName) {
      case 'Subscription':
        if (!plan) return 'Choose a plan.'
        if (!wholeNumber(subscription.durationDays, 1)) return 'Duration must be at least 1 day.'
        if (!wholeNumber(subscription.graceDays, 0)) return 'Grace period must be 0 or more days.'
        return null
      case 'Organization':
        if (ownerEmail.checking) return 'Still checking the email. Try again in a moment.'
        return personError(owner, { phone: false }) ?? ownerEmail.takenReason
      case 'Permissions':
        return permissions.length === 0 ? 'Select at least one permission.' : null
      case 'Team':
        return teamError(managers, owner.email)
      default:
        return null
    }
  }

  function goNext() {
    const found = stepProblem()
    if (found) setProblem(found)
    else goTo(step + 1)
  }

  async function create() {
    if (!plan || submitting) return
    setSubmitting(true)
    setProblem(null)
    try {
      const name = owner.name.trim()
      const email = owner.email.trim().toLowerCase()
      const result = await UserService.createOrganization({
        name,
        email,
        password: owner.password,
        permissions,
        features,
        profileImage: await uploadPhoto(owner),
      })
      if (!result.success || !result.organization) throw new Error(result.error || 'Failed to create organization')
      const organizationId = result.organization.id

      // The login exists from here on, so creating it again would fail. What goes
      // wrong below is reported and finished on the page that opens next.
      const problems: string[] = []
      let nextPath = listPath

      await SubscriptionService.createSubscription(organizationId, {
        plan_template_id: plan.id,
        subscription_type: subscription.type,
        duration_days: Number(subscription.durationDays),
        grace_period_days: Number(subscription.graceDays),
        addon_modules: chosenAddons.map((addon) => addon.module_key),
        notes: 'Created during organization onboarding',
      }).catch((error) => {
        problems.push(`Subscription not saved: ${errorMessage(error)}`)
        nextPath = '/subscriptions/create'
      })

      // The organization works without these, so they never hold it up.
      void sendOrganizationWelcomeNotification({
        organizationId,
        organizationName: name,
        organizationEmail: email,
        createdByUserId: profile?.id ?? '',
        createdByUserName: profile?.name ?? 'Administrator',
      }).catch((error) => console.error('Welcome email failed:', error))

      if (!singleModule) {
        void DefaultRulesService.initializeDefaultRules(organizationId).catch((error) =>
          console.error('Default assignment rules failed:', error)
        )
        for (const manager of managers) {
          try {
            const agents = await Promise.all(
              manager.agents.map(async (agent) => ({
                name: agent.name.trim(),
                email: agent.email.trim().toLowerCase(),
                password: agent.password.trim(),
                phone: agent.phone.trim(),
                profileImage: await uploadPhoto(agent),
              }))
            )
            const added = await UserService.createManager({
              name: manager.name.trim(),
              email: manager.email.trim().toLowerCase(),
              password: manager.password,
              phone: manager.phone.trim(),
              organizationId,
              profileImage: await uploadPhoto(manager),
              initialAgents: agents,
            })
            if (!added.success || !added.manager) throw new Error(added.error || 'Failed to create the manager')
          } catch (error) {
            problems.push(`${manager.name.trim()} not added: ${errorMessage(error)}`)
            if (nextPath === listPath) nextPath = `${listPath}/${organizationId}`
          }
        }
      }

      void queryClient.invalidateQueries({ queryKey: ['organizations-summary'] })
      void queryClient.invalidateQueries({ queryKey: ORGANIZATIONS_KEY })
      toast.success(`${name} created`)
      problems.forEach((problem) => toast.warn(problem, { autoClose: false }))
      setDonePath(nextPath)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Add Organization"
        subtitle="Set up a customer's plan, owner login and permissions."
        icon="fas fa-building"
        onBack={() => void attemptNavigation(listPath)}
      />

      {catalog.isLoading ? (
        <Loader embedded label="Loading plans..." />
      ) : (
        <div className="flex flex-col gap-3">
          <StepBar steps={steps} current={step} onStepClick={submitting ? undefined : goTo} />

          <Form
            className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5"
            onSubmit={() => {
              if (!isReview) goNext()
            }}
          >
            {catalog.isError && (
              <Alert
                action={
                  <Button size="xs" variant="secondary" onClick={() => void catalog.refetch()}>
                    Try again
                  </Button>
                }
              >
                Plans could not be loaded: {errorMessage(catalog.error)}
              </Alert>
            )}

            {stepName === 'Subscription' && (
              <>
                <FormSection title="Subscription type" icon="fas fa-credit-card">
                  <SubscriptionTypePicker
                    value={subscription.type}
                    onChange={(type) => setSubscription((prev) => ({ ...prev, type, durationDays: DAYS_FOR[type] }))}
                  />
                </FormSection>
                <FormSection title="Plan" icon="fas fa-layer-group" description="The plan decides which modules the organization can open.">
                  <PlanPicker
                    plans={plans}
                    addons={addons}
                    value={subscription.planId}
                    onChange={(chosen) =>
                      setSubscription((prev) => ({
                        ...prev,
                        planId: chosen.id,
                        addons: prev.addons.filter((key) => !chosen.included_modules.includes(key)),
                      }))
                    }
                  />
                </FormSection>
                {plan && (
                  <FormSection title="Add-ons" icon="fas fa-puzzle-piece" description="Optional modules on top of the plan.">
                    <AddonPicker
                      addons={offeredAddons}
                      selected={subscription.addons}
                      onToggle={(key) =>
                        setSubscription((prev) => ({
                          ...prev,
                          addons: prev.addons.includes(key) ? prev.addons.filter((item) => item !== key) : [...prev.addons, key],
                        }))
                      }
                    />
                  </FormSection>
                )}
                <FormSection title="Period" icon="fas fa-calendar-days">
                  <FormGrid columns={3}>
                    <FormField label="Duration (days)" required>
                      <Input
                        type="number"
                        min={1}
                        value={subscription.durationDays}
                        onChange={(event) => setSubscription((prev) => ({ ...prev, durationDays: event.target.value }))}
                      />
                    </FormField>
                    <FormField label="Grace period (days)" required>
                      <Input
                        type="number"
                        min={0}
                        value={subscription.graceDays}
                        onChange={(event) => setSubscription((prev) => ({ ...prev, graceDays: event.target.value }))}
                      />
                    </FormField>
                    <FormField label="Total price">
                      <Input readOnly value={formatCurrency(totalPrice)} aria-label="Total price" className="font-semibold" />
                    </FormField>
                  </FormGrid>
                </FormSection>
              </>
            )}

            {stepName === 'Organization' && (
              <FormSection
                title="Organization and owner login"
                icon="fas fa-user-shield"
                description="The owner signs in with this email and password and controls the whole organization."
              >
                <PersonFields
                  value={owner}
                  onChange={(patch) => setOwner((prev) => ({ ...prev, ...patch }))}
                  nameLabel="Organization name"
                  namePlaceholder="Enter organization name"
                  withPhone={false}
                />
              </FormSection>
            )}

            {stepName === 'Permissions' && (
              <PermissionChecklist tabs={tabs} selected={permissions} onChange={setPermissions} />
            )}

            {stepName === 'Team' && (
              <FormSection
                title="Managers and agents"
                icon="fas fa-users"
                description="Each manager needs at least one agent."
                actions={
                  <span className="text-[11px] text-neutral-500">
                    {managers.length} managers, {agentCount(managers)} agents
                  </span>
                }
              >
                <TeamPlanner managers={managers} onChange={setManagers} />
              </FormSection>
            )}

            {isReview && (
              <FormSection title="Check before creating" icon="fas fa-clipboard-check">
                <dl className="grid gap-px overflow-hidden rounded-lg border border-neutral-200 bg-neutral-200 sm:grid-cols-2">
                  <ReviewRow label="Organization">{owner.name}</ReviewRow>
                  <ReviewRow label="Owner login">{owner.email}</ReviewRow>
                  <ReviewRow label="Plan">
                    {plan?.name} ({subscription.type === 'trial' ? 'trial' : 'direct subscription'})
                  </ReviewRow>
                  <ReviewRow label="Total price">{formatCurrency(totalPrice)}</ReviewRow>
                  <ReviewRow label="Period">
                    {subscription.durationDays} days, then {subscription.graceDays} days of grace
                  </ReviewRow>
                  <ReviewRow label="Permissions">{permissions.length} selected</ReviewRow>
                  {!singleModule && (
                    <>
                      <ReviewRow label="Team">
                        {managers.length} managers, {agentCount(managers)} agents
                      </ReviewRow>
                    </>
                  )}
                  <ReviewRow label={`Modules (${features.length})`} wide>
                    <ModuleChips modules={features} />
                  </ReviewRow>
                </dl>
              </FormSection>
            )}

            {problem && <Alert>{problem}</Alert>}

            <FormActions secondary={plan ? `${plan.name} · ${formatCurrency(totalPrice)}` : undefined}>
              {step === 0 ? (
                <Button variant="secondary" onClick={() => void attemptNavigation(listPath)}>
                  Cancel
                </Button>
              ) : (
                <Button variant="secondary" icon="fas fa-arrow-left" disabled={submitting} onClick={() => goTo(step - 1)}>
                  Back
                </Button>
              )}
              {isReview ? (
                <Button
                  key="create"
                  icon="fas fa-check"
                  loading={submitting}
                  // The second click of a double click on Continue lands here.
                  onClick={(event) => {
                    if (event.detail < 2) void create()
                  }}
                >
                  Create Organization
                </Button>
              ) : (
                <Button key="next" type="submit" trailingIcon="fas fa-arrow-right">
                  Continue
                </Button>
              )}
            </FormActions>
          </Form>
        </div>
      )}
    </div>
  )
}

function ReviewRow({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`bg-white px-3 py-2 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className="text-[11px] text-neutral-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-neutral-900">{children}</dd>
    </div>
  )
}
