import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'react-toastify'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import { WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import type { CreateShiftData, CreateWorkingDayPlanData } from '@hrms/types'

const showError = (error: Error) => toast.error(error.message || 'Something went wrong')

/** The organization's shifts, and saving or deleting one. */
export function useShifts() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const queryClient = useQueryClient()
  const service = useMemo(() => (profile ? new ShiftService(profile) : null), [profile])
  const queryKey = ['hrms', 'shifts', organizationId]
  const refresh = () => queryClient.invalidateQueries({ queryKey })

  const list = useQuery({
    queryKey,
    queryFn: () => service!.getShifts(organizationId!),
    enabled: Boolean(service && organizationId),
  })
  const save = useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: CreateShiftData }) => {
      if (id) await service!.updateShift(id, values)
      else await service!.createShift(organizationId!, values)
    },
    onSuccess: (_, { id }) => {
      toast.success(id ? 'Shift updated' : 'Shift created')
      return refresh()
    },
    onError: showError,
  })
  const remove = useMutation({
    mutationFn: (id: string) => service!.deleteShift(id),
    onSuccess: () => {
      toast.success('Shift deleted')
      return refresh()
    },
    onError: showError,
  })

  return { list, save, remove }
}

/** The organization's working-day plans with how many employees follow each. */
export function useWorkingDayPlans() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const queryClient = useQueryClient()
  const service = useMemo(() => (profile ? new WorkingDayPlanService(profile) : null), [profile])
  const queryKey = ['hrms', 'working-day-plans', organizationId]
  const refresh = () => queryClient.invalidateQueries({ queryKey })

  const list = useQuery({
    queryKey,
    queryFn: async () => {
      const plans = await service!.getPlans(organizationId!)
      return Promise.all(
        plans.map(async (plan) => ({
          ...plan,
          employee_count: await service!.getEmployeeCountByPlan(plan.id),
        }))
      )
    },
    enabled: Boolean(service && organizationId),
  })
  const save = useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: CreateWorkingDayPlanData }) => {
      if (id) await service!.updatePlan(id, values)
      else await service!.createPlan(organizationId!, values)
    },
    onSuccess: (_, { id }) => {
      toast.success(id ? 'Plan updated' : 'Plan created')
      return refresh()
    },
    onError: showError,
  })
  const remove = useMutation({
    mutationFn: (id: string) => service!.deletePlan(id),
    onSuccess: () => {
      toast.success('Plan deleted')
      return refresh()
    },
    onError: showError,
  })

  return { list, save, remove }
}
