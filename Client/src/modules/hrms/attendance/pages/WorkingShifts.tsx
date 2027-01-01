import { useState } from 'react'
import Loader from '@shared/components/Loader'
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  PageHeader,
  RowActions,
  ScrollableTabs,
  type DataTableColumn,
} from '@shared/components/ui'
import { EntrySearch } from '@shared/components/workbench'
import { useEntrySearch } from '@shared/hooks/useEntrySearch'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { hasPermissionSync } from '@shared/utils/permissions'
import { usePermissions } from '@core/auth/permissions-context'
import { DAY_LABELS, WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import ShiftFormModal from '@hrms/attendance/components/ShiftFormModal'
import WorkingDayPlanFormModal from '@hrms/attendance/components/WorkingDayPlanFormModal'
import { useShifts, useWorkingDayPlans } from '@hrms/attendance/hooks/useSchedules'
import { formatShiftTime, isOvernight, onTimeUntil, shiftDuration } from '@hrms/attendance/utils/shiftTime'
import type { WeekDay, WorkingDayPlan, WorkingShift } from '@hrms/types'

type PlanRow = WorkingDayPlan & { employee_count: number }

const TABS = [
  { key: 'shifts' as const, label: 'Shifts', icon: 'fa-business-time' },
  { key: 'days' as const, label: 'Working Days', icon: 'fa-calendar-week' },
]

const SHIFT_COLUMNS: DataTableColumn<WorkingShift>[] = [
  {
    key: 'shift_name',
    header: 'Shift',
    isTitle: true,
    cell: (shift) => <span className="font-semibold text-neutral-900">{shift.shift_name}</span>,
  },
  {
    key: 'start_time',
    header: 'Timing',
    phone: true,
    cell: (shift) => (
      <span className="whitespace-nowrap">
        {formatShiftTime(shift.start_time)} – {formatShiftTime(shift.end_time)}
        {isOvernight(shift) && ' (next day)'}
      </span>
    ),
  },
  {
    key: 'duration',
    header: 'Duration',
    phone: true,
    cell: (shift) => shiftDuration(shift.start_time, shift.end_time),
  },
  {
    key: 'grace_minutes',
    header: 'Grace',
    phone: true,
    cell: (shift) => `${shift.grace_minutes} min`,
  },
  {
    key: 'on_time',
    header: 'On time until',
    phone: true,
    cell: (shift) => (
      <span className="whitespace-nowrap">{onTimeUntil(shift.start_time, shift.grace_minutes)}</span>
    ),
  },
]

function DayList({ days, muted = false }: { days: WeekDay[]; muted?: boolean }) {
  if (days.length === 0) return <span className="text-neutral-400">None</span>
  return (
    <span className="flex flex-wrap gap-1">
      {[...days]
        .sort((a, b) => a - b)
        .map((day) => (
          <span
            key={day}
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
              muted ? 'bg-neutral-100 text-neutral-600' : 'bg-primary/10 text-primary-700'
            }`}
          >
            {DAY_LABELS[day]}
          </span>
        ))}
    </span>
  )
}

const PLAN_COLUMNS: DataTableColumn<PlanRow>[] = [
  {
    key: 'plan_name',
    header: 'Plan',
    isTitle: true,
    cell: (plan) => <span className="font-semibold text-neutral-900">{plan.plan_name}</span>,
  },
  {
    key: 'working_days',
    header: 'Working days',
    phone: true,
    cell: (plan) => <DayList days={plan.working_days} />,
  },
  {
    key: 'holidays',
    header: 'Weekly off',
    phone: true,
    cell: (plan) => <DayList days={WorkingDayPlanService.getHolidayDays(plan)} muted />,
  },
  { key: 'employee_count', header: 'Employees', phone: true, cell: (plan) => plan.employee_count },
]

function ShiftsTab({ canManage }: { canManage: boolean }) {
  const { list, save, remove } = useShifts()
  const entry = useEntrySearch<WorkingShift>()
  const [deleting, setDeleting] = useState<WorkingShift | null>(null)
  const shifts = list.data ?? []

  return (
    <>
      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="New shift"
        entry={
          <ShiftFormModal
            shift={entry.record}
            shifts={shifts}
            saving={save.isPending}
            onClose={entry.close}
            onSave={(values) => save.mutate({ id: entry.record?.id, values }, { onSuccess: entry.close })}
          />
        }
      >
        <DataTable<WorkingShift>
          title="Shifts"
          data={shifts}
          columns={SHIFT_COLUMNS}
          loading={list.isPending}
          searchPlaceholder="Search shifts"
          searchKeys={['shift_name']}
          rowActions={
            canManage
              ? (shift) => (
                  <RowActions
                    label={shift.shift_name}
                    onEdit={() => entry.open(shift)}
                    onDelete={() => setDeleting(shift)}
                  />
                )
              : undefined
          }
          emptyState={
            list.isError ? (
              <EmptyState
                compact
                icon="fa-triangle-exclamation"
                title="Could not load shifts"
                actionLabel="Try again"
                onAction={() => void list.refetch()}
              />
            ) : shifts.length === 0 ? (
              <EmptyState
                compact
                icon="fa-business-time"
                title="No shifts yet"
                description="Add a shift to set when employees start and finish."
                actionLabel={canManage ? 'New shift' : undefined}
                onAction={entry.openNew}
              />
            ) : undefined
          }
        />
      </EntrySearch>

      <ConfirmDialog
        isOpen={deleting !== null}
        title={`Delete ${deleting?.shift_name ?? 'shift'}?`}
        message="Employees on this shift will be left without one."
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })
        }}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

function WorkingDaysTab({ canManage }: { canManage: boolean }) {
  const { list, save, remove } = useWorkingDayPlans()
  const entry = useEntrySearch<PlanRow>()
  const [deleting, setDeleting] = useState<PlanRow | null>(null)
  const plans = list.data ?? []

  return (
    <>
      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="New plan"
        entry={
          <WorkingDayPlanFormModal
            plan={entry.record}
            plans={plans}
            saving={save.isPending}
            onClose={entry.close}
            onSave={(values) => save.mutate({ id: entry.record?.id, values }, { onSuccess: entry.close })}
          />
        }
      >
        <DataTable<PlanRow>
          title="Working-day plans"
          data={plans}
          columns={PLAN_COLUMNS}
          loading={list.isPending}
          searchPlaceholder="Search plans"
          searchKeys={['plan_name']}
          rowActions={
            canManage
              ? (plan) => (
                  <RowActions
                    label={plan.plan_name}
                    onEdit={() => entry.open(plan)}
                    onDelete={() => setDeleting(plan)}
                  />
                )
              : undefined
          }
          emptyState={
            list.isError ? (
              <EmptyState
                compact
                icon="fa-triangle-exclamation"
                title="Could not load working-day plans"
                actionLabel="Try again"
                onAction={() => void list.refetch()}
              />
            ) : plans.length === 0 ? (
              <EmptyState
                compact
                icon="fa-calendar-week"
                title="No working-day plans yet"
                description="Add a plan to set which days of the week employees work."
                actionLabel={canManage ? 'New plan' : undefined}
                onAction={entry.openNew}
              />
            ) : undefined
          }
        />
      </EntrySearch>

      <ConfirmDialog
        isOpen={deleting !== null}
        title={`Delete ${deleting?.plan_name ?? 'plan'}?`}
        message="Employees on this plan will be left without one."
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })
        }}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

/** Shift timings and weekly working days, one tab each. */
export default function WorkingShifts() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { loading: organizationLoading } = useHRMSOrganization()
  const { permissions } = usePermissions()
  const [tab, setTab] = useState<'shifts' | 'days'>('shifts')

  if (profileLoading || organizationLoading) return <Loader />

  const isManager = ['administrator', 'organization', 'hr'].includes(profile?.role ?? '')
  const canManageShifts =
    isManager ||
    profile?.system_role === 'user' ||
    hasPermissionSync(profile, 'working_shift', permissions)
  const canManageDays = isManager || hasPermissionSync(profile, 'working_days', permissions)

  if (!canManageShifts && !canManageDays) {
    return (
      <EmptyState
        icon="fa-lock"
        title="No access"
        description="You do not have permission to manage shifts or working days."
      />
    )
  }

  return (
    <div className="w-full">
      <PageHeader
        title="Working Schedules"
        subtitle="Shift timings and weekly working days for employees"
        icon="fa-solid fa-business-time"
      />
      <ScrollableTabs
        tabs={TABS}
        activeTab={tab}
        onChange={setTab}
        sticky={false}
        containerClassName="mb-3"
      />
      {tab === 'shifts' ? (
        <ShiftsTab canManage={canManageShifts} />
      ) : (
        <WorkingDaysTab canManage={canManageDays} />
      )}
    </div>
  )
}
